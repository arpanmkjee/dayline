import { randomBytes } from 'node:crypto';
import {
  isRealAddress,
  isTimeZone,
  secretProblems,
  settingProblems,
} from '../../src/lib/settings.ts';
import { addressOf, type Config, isAppName, isDomain, mergeConfig, sender } from './config.ts';

export interface Question {
  text: string;
  initial?: string;
  secret?: boolean;
  /** Returns what is wrong with the answer. */
  check?: (answer: string) => string | false;
}

/** Everything that touches the outside world, so the tests can replace it. */
export interface Tools {
  say(text: string): void;
  ask(question: Question): Promise<string>;
  confirm(text: string): Promise<boolean>;
  /** Runs Wrangler and returns what it prints. */
  read(args: string[], accountId?: string): Promise<string>;
  /** Runs Wrangler and shows what it prints. */
  run(args: string[], accountId?: string): Promise<void>;
  loadSaved(): Config | null;
  save(config: Config): void;
  /** Reads a file of the project. */
  readProjectFile(path: string): string;
  /** Writes a private file that exists only until `use` ends. */
  withFile(name: string, contents: string, use: (path: string) => Promise<void>): Promise<void>;
}

type Secrets = Partial<
  Record<'AUTH_SECRET' | 'RESEND_API_KEY' | 'GITHUB_TOKEN' | 'LINEAR_API_KEY', string>
>;

/** A problem that the person can correct. It needs no stack trace. */
export class Stop extends Error {}

export const CONFIG_FILE = 'wrangler.live.json';
const WITH_CONFIG = ['--config', CONFIG_FILE];

const required = (answer: string) => answer === '' && 'Please enter a value.';

/** Wrangler can print warnings before the JSON. */
function parseOutput<T>(output: string): T {
  const start = output.search(/^[[{]/m);
  if (start < 0) throw new Error(`Wrangler did not print JSON:\n${output}`);
  return JSON.parse(output.slice(start));
}

async function chooseAccount(tools: Tools): Promise<string> {
  type Login = { loggedIn: boolean; accounts?: { id: string; name: string }[] };
  // Wrangler ends with an error when nobody is signed in.
  const whoami = async () =>
    parseOutput<Login>(await tools.read(['whoami', '--json']).catch(() => '{"loggedIn":false}'));

  let login = await whoami();
  if (!login.loggedIn) {
    tools.say('Sign in to Cloudflare in the browser window that opens.');
    await tools.run(['login']);
    login = await whoami();
  }
  const accounts = login.accounts ?? [];
  const [first] = accounts;
  if (!login.loggedIn || !first) throw new Stop('Cloudflare shows no account for this sign-in.');
  if (accounts.length === 1) return first.id;

  tools.say(accounts.map(({ name }, index) => `  ${index + 1}. ${name}`).join('\n'));
  const answer = await tools.ask({
    text: 'Which Cloudflare account? Enter the number',
    check: (value) => !accounts[Number(value) - 1] && 'Please enter a number from the list.',
  });
  return (accounts[Number(answer) - 1] as { id: string }).id;
}

/** The names of the secrets, or null when the app does not exist yet. */
async function findSecrets(tools: Tools, config: Config): Promise<string[] | null> {
  try {
    const output = await tools.read(['secret', 'list', '--name', config.name], config.account_id);
    return parseOutput<{ name: string }[]>(output).map(({ name }) => name);
  } catch (error) {
    if (/not found/i.test(String(error))) return null;
    throw error;
  }
}

/** Asks for the settings. The current values are the suggestions. */
async function askSettings(tools: Tools, config: Config, isNew: boolean): Promise<Config> {
  const { vars } = config;
  const known = (value: string | undefined) => (isNew ? undefined : value);
  const address = (value: string) =>
    !isRealAddress(value) && 'Please enter a real email address, such as you@your-domain.com.';

  const name = isNew
    ? await tools.ask({
        text: 'Name of the app on Cloudflare',
        initial: config.name,
        check: (value) => !isAppName(value) && 'Use small letters, digits and hyphens.',
      })
    : config.name;
  const agency = await tools.ask({
    text: 'Name of your agency',
    initial: known(vars.AGENCY_NAME),
    check: required,
  });
  const owner = await tools.ask({
    text: 'Your name',
    initial: known(vars.OWNER_NAME),
    check: required,
  });
  const ownerEmail = await tools.ask({
    text: 'Your email address (the only one with agency access)',
    initial: known(vars.OWNER_EMAIL),
    check: address,
  });
  const from = await tools.ask({
    text: 'Send emails from this address (its domain must be verified in Resend)',
    initial: known(addressOf(vars.EMAIL_FROM ?? '')),
    check: address,
  });
  const timeZone = await tools.ask({
    text: 'Time zone',
    initial: known(vars.TIME_ZONE) ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    check: (value) => !isTimeZone(value) && 'Use a name such as Europe/Berlin.',
  });
  const domain = await tools.ask({
    text: 'Web address on a domain in this Cloudflare account, or "none" for a free workers.dev address',
    initial: config.routes?.[0]?.pattern ?? 'none',
    check: (value) =>
      value !== 'none' &&
      !isDomain(value) &&
      'Enter only the name, such as portal.your-domain.com.',
  });

  const reply = await tools.ask({
    text: 'Address that turns answers by email into comments, or "none" (it needs Email Routing, see docs/install.md)',
    initial: known(vars.REPLY_ADDRESS) || 'none',
    check: (value) => value !== 'none' && address(value),
  });

  const { routes: _, addresses, ...rest } = config;
  return {
    ...rest,
    name,
    workers_dev: domain === 'none',
    // An empty list removes the rule of an earlier answer.
    ...(reply !== 'none' ? { addresses: [reply] } : addresses && { addresses: [] }),
    ...(domain !== 'none' && { routes: [{ pattern: domain, custom_domain: true }] }),
    vars: {
      ...vars,
      AGENCY_NAME: agency,
      OWNER_NAME: owner,
      OWNER_EMAIL: ownerEmail,
      TIME_ZONE: timeZone,
      EMAIL_FROM: sender(agency, from),
      REPLY_ADDRESS: reply === 'none' ? '' : reply,
    },
    d1_databases: config.d1_databases.map((database) => ({ ...database, database_name: name })),
  };
}

/** Finds the storage by name, or creates it, and returns its id. */
async function ensureStorage(
  tools: Tools,
  config: Config,
  kind: { label: string; name: string; list: string[]; create: string[] },
  onlyInEurope: () => Promise<boolean>,
): Promise<string> {
  type Item = { name?: string; title?: string; uuid?: string; id?: string };
  const find = async () => {
    const items = parseOutput<Item[]>(await tools.read(kind.list, config.account_id));
    const item = items.find(({ name, title }) => (name ?? title) === kind.name);
    return item?.uuid ?? item?.id;
  };

  const existing = await find();
  if (existing) {
    const use = await tools.confirm(
      `Your account already has a ${kind.label} with the name "${kind.name}". Use it for Dayline?`,
    );
    if (use) return existing;
    throw new Stop(
      `Nothing was changed in that ${kind.label}. Delete ${CONFIG_FILE} and start again with another app name.`,
    );
  }
  const place = (await onlyInEurope()) ? ['--jurisdiction', 'eu'] : [];
  await tools.read([...kind.create, kind.name, ...place], config.account_id);
  const created = await find();
  if (!created) throw new Error(`Cloudflare does not list the new ${kind.label}.`);
  tools.say(`Created the ${kind.label} "${kind.name}".`);
  return created;
}

async function ensureStorages(tools: Tools, config: Config): Promise<void> {
  let answer: Promise<boolean> | undefined;
  const onlyInEurope = () => {
    answer ??= tools.confirm(
      'Store the data only in the European Union? You cannot change this later.',
    );
    return answer;
  };
  for (const database of config.d1_databases) {
    if (database.database_id) continue;
    database.database_id = await ensureStorage(
      tools,
      config,
      {
        label: 'database',
        name: config.name,
        list: ['d1', 'list', '--json'],
        create: ['d1', 'create'],
      },
      onlyInEurope,
    );
    // Saved after each step, so a run that stops can continue.
    tools.save(config);
  }
  for (const namespace of config.kv_namespaces) {
    if (namespace.id) continue;
    namespace.id = await ensureStorage(
      tools,
      config,
      {
        label: 'file storage',
        name: `${config.name}-files`,
        list: ['kv', 'namespace', 'list'],
        create: ['kv', 'namespace', 'create'],
      },
      onlyInEurope,
    );
    tools.save(config);
  }
}

async function chooseSecrets(tools: Tools, existing: string[], edit: boolean): Promise<Secrets> {
  const secrets: Secrets = {};
  // A new value would make the sign-in codes that are on their way useless, so it stays.
  if (!existing.includes('AUTH_SECRET')) secrets.AUTH_SECRET = randomBytes(32).toString('hex');
  const hasKey = existing.includes('RESEND_API_KEY');
  if (!hasKey || edit) {
    const key = await tools.ask({
      text: hasKey
        ? 'API key of Resend (press Enter to keep the current one)'
        : 'API key of Resend, with "Sending access"',
      secret: true,
      check: (value) =>
        !(hasKey && value === '') &&
        !value.startsWith('re_') &&
        'A key of Resend starts with "re_".',
    });
    if (key) secrets.RESEND_API_KEY = key;
    const hasToken = existing.includes('GITHUB_TOKEN');
    const token = await tools.ask({
      text: hasToken
        ? 'GitHub token for drafts (press Enter to keep the current one)'
        : 'GitHub token for drafts from private repositories (press Enter for none)',
      secret: true,
      check: (value) =>
        value !== '' &&
        !/^(github_pat_|ghp_)/.test(value) &&
        'A token of GitHub starts with "github_pat_".',
    });
    if (token) secrets.GITHUB_TOKEN = token;
    const linear = await tools.ask({
      text: existing.includes('LINEAR_API_KEY')
        ? 'Linear key for phases and reported problems (press Enter to keep the current one)'
        : 'Linear key for phases and reported problems (press Enter for none)',
      secret: true,
      check: (value) =>
        value !== '' && !value.startsWith('lin_api_') && 'A key of Linear starts with "lin_api_".',
    });
    if (linear) secrets.LINEAR_API_KEY = linear;
  }
  return secrets;
}

/** Runs a query on the live database and returns its rows. */
async function query<T>(tools: Tools, config: Config, sql: string): Promise<T[]> {
  const output = await tools.read(
    ['d1', 'execute', 'DB', '--remote', '--json', '--command', sql, ...WITH_CONFIG],
    config.account_id,
  );
  return parseOutput<{ results: T[] }[]>(output)[0]?.results ?? [];
}

const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;

/** The demo data, with the real owner as the person who writes the updates and answers. */
export const demoFor = (sql: string, owner: string, agency: string) =>
  sql
    .replaceAll(
      "'agency', 'Maya Rao', 'Northlight Studio'",
      () => `'agency', ${quote(owner)}, ${quote(agency)}`,
    )
    .replaceAll("author_name = 'Maya Rao'", () => `author_name = ${quote(owner)}`);

async function addDemo(tools: Tools, config: Config): Promise<void> {
  const [found] = await query<{ total: number }>(
    tools,
    config,
    'SELECT (SELECT COUNT(*) FROM projects) + (SELECT COUNT(*) FROM customers) AS total',
  );
  if (found?.total !== 0) {
    tools.say('The database already has customers or projects, so no demo data was added.');
    return;
  }
  const { OWNER_NAME = '', AGENCY_NAME = '' } = config.vars;
  const sql = demoFor(tools.readProjectFile('seed/demo.sql'), OWNER_NAME, AGENCY_NAME);
  await tools.withFile('demo.sql', sql, (path) =>
    tools.run(
      ['d1', 'execute', 'DB', '--remote', '--yes', '--file', path, ...WITH_CONFIG],
      config.account_id,
    ),
  );
}

/** Removes only the demo data, and the files that somebody uploaded to its projects. */
export async function removeDemo(tools: Tools, base: Config): Promise<void> {
  const saved = tools.loadSaved();
  if (!saved) throw new Stop('Dayline is not installed from this folder.');
  const config = mergeConfig(base, saved);
  const sure = await tools.confirm(
    'Remove the demo customers and projects, with everything that you added to them?',
  );
  if (!sure) throw new Stop('Nothing was changed.');
  // The live configuration must be current, because the commands below read it.
  tools.save(config);
  const files = await query<{ id: string }>(
    tools,
    config,
    "SELECT id FROM files WHERE project_id LIKE '00000000-0000-4000-8000-%'",
  );
  for (const { id } of files) {
    await tools.read(
      ['kv', 'key', 'delete', id, '--binding', 'FILES', '--remote', ...WITH_CONFIG],
      config.account_id,
    );
  }
  await tools.run(
    ['d1', 'execute', 'DB', '--remote', '--yes', '--file', 'seed/clear-demo.sql', ...WITH_CONFIG],
    config.account_id,
  );
  tools.say('The demo data is gone. Your own customers and projects are still there.');
}

/** Installs Dayline, or updates it when it is already there. */
export async function deploy(tools: Tools, base: Config, edit: boolean): Promise<void> {
  const saved = tools.loadSaved();
  const isNew = !saved;
  let config = mergeConfig(base, saved);
  config.account_id ??= await chooseAccount(tools);
  if (isNew || edit) config = await askSettings(tools, config, isNew);

  const problems = settingProblems(config.vars);
  if (problems.length > 0) {
    throw new Stop(
      `These settings are not safe for a live site:\n${problems.map((line) => `  - ${line}`).join('\n')}\nCorrect them with: npm run deploy -- --edit`,
    );
  }

  const existingSecrets = await findSecrets(tools, config);
  const address = config.routes?.[0]?.pattern;
  if (isNew || edit) {
    if (isNew && existingSecrets) {
      tools.say(`\nYour account already has an app with the name "${config.name}".`);
      tools.say('If you continue, Dayline replaces its code.');
    }
    tools.say(
      `\n${config.vars.AGENCY_NAME} · ${config.vars.OWNER_EMAIL}\nAddress: ${address ?? 'a free workers.dev address'}\nEmails from: ${config.vars.EMAIL_FROM}\n`,
    );
    if (!(await tools.confirm('Put Dayline online with these settings?')))
      throw new Stop('Nothing was changed.');
  }

  // Only before the first installation, so demo data never mixes with real data.
  const wantsDemo =
    !existingSecrets &&
    (await tools.confirm(
      'Add demo customers and projects, to try Dayline? You can remove them later.',
    ));

  const secrets = await chooseSecrets(tools, existingSecrets ?? [], edit);
  const wrongSecrets = secretProblems({
    AUTH_SECRET: 'x'.repeat(32),
    RESEND_API_KEY: 'kept',
    ...secrets,
  });
  if (wrongSecrets.length > 0) throw new Stop(wrongSecrets.join('\n'));

  tools.save(config);
  await ensureStorages(tools, config);
  await tools.run(
    ['d1', 'migrations', 'apply', 'DB', '--remote', '--force', ...WITH_CONFIG],
    config.account_id,
  );
  if (wantsDemo) await addDemo(tools, config);
  if (Object.keys(secrets).length > 0) {
    // In the same step as the code, so the app never runs without its secrets.
    await tools.withFile('secrets.json', JSON.stringify(secrets), (path) =>
      tools.run(['deploy', ...WITH_CONFIG, '--secrets-file', path], config.account_id),
    );
  } else {
    await tools.run(['deploy', ...WITH_CONFIG], config.account_id);
  }

  tools.say(
    address
      ? `\nDayline is online: https://${address}\nA new address can need a few minutes.`
      : '\nDayline is online at the workers.dev address above.',
  );
  if (wantsDemo) tools.say('To remove the demo data: npm run deploy -- --remove-demo');
  tools.say(
    `Sign in with ${config.vars.OWNER_EMAIL}.\nTo update later, run "git pull", "npm ci" and "npm run deploy".`,
  );
}
