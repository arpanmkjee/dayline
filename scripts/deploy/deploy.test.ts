import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { type Config, isAppName, isDomain, mergeConfig, parseJsonc, sender } from './config.ts';
import { demoFor, deploy, type Question, removeDemo, type Tools } from './deploy.ts';

const base = (): Config =>
  parseJsonc(readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8'));

const ANSWERS: Record<string, string> = {
  'Name of the app': 'dayline',
  'Name of your agency': 'Northlight Studio',
  'Your name': 'Maya Rao',
  'Your email address': 'maya@northlight.test',
  'Send emails from': 'hello@updates.northlight.test',
  'Time zone': 'Europe/Berlin',
  'Web address': 'portal.northlight.test',
  'API key': 're_test_key',
};

/** A small Cloudflare account that keeps what the commands create. */
class Account {
  loggedIn = true;
  accounts = [{ id: 'account-1', name: 'Northlight' }];
  databases: { name: string; uuid: string }[] = [];
  namespaces: { title: string; id: string }[] = [];
  /** null: the app does not exist. */
  secrets: Record<string, string> | null = null;
  saved: Config | null = null;
  answers = { ...ANSWERS };
  refuse = ['Add demo'];
  /** What the queries on the database find. */
  rows: unknown[] = [{ total: 0 }];
  files: Record<string, string> = {};
  failAt = '';
  commands: string[] = [];
  asked: string[] = [];
  said: string[] = [];

  deploy(edit = false) {
    this.commands = [];
    this.asked = [];
    return deploy(this.tools(), base(), edit);
  }

  removeDemo() {
    this.commands = [];
    return removeDemo(this.tools(), base());
  }

  private wrangler(args: string[]): string {
    const command = args.join(' ');
    this.commands.push(command);
    if (this.failAt && command.startsWith(this.failAt)) throw new Error('No connection.');
    if (command === 'whoami --json') {
      if (!this.loggedIn) throw new Error('Not signed in.');
      return JSON.stringify({ loggedIn: true, accounts: this.accounts });
    }
    if (command === 'login') this.loggedIn = true;
    if (command === 'd1 list --json') return `A warning [1]\n${JSON.stringify(this.databases)}`;
    if (command === 'kv namespace list') return JSON.stringify(this.namespaces);
    if (command.startsWith('d1 create'))
      this.databases.push({ name: args[2] ?? '', uuid: 'database-1' });
    if (command.startsWith('kv namespace create'))
      this.namespaces.push({ title: args[3] ?? '', id: 'files-1' });
    if (command.startsWith('secret list')) {
      if (!this.secrets) throw new Error('Worker "dayline" not found.');
      return JSON.stringify(Object.keys(this.secrets).map((name) => ({ name })));
    }
    if (command.includes('--json --command')) return JSON.stringify([{ results: this.rows }]);
    if (args[0] === 'deploy') this.secrets ??= {};
    return '';
  }

  private tools(): Tools {
    return {
      say: (text) => this.said.push(text),
      ask: async (question: Question) => {
        this.asked.push(question.text);
        const key = Object.keys(this.answers).find((start) => question.text.startsWith(start));
        const answer = (key && this.answers[key]) || question.initial || '';
        const problem = question.check?.(answer);
        if (problem) throw new Error(`${question.text}: ${problem}`);
        return answer;
      },
      confirm: async (text) => {
        this.asked.push(text);
        return !this.refuse.some((start) => text.startsWith(start));
      },
      read: async (args) => this.wrangler(args),
      run: async (args) => {
        this.wrangler(args);
      },
      loadSaved: () => structuredClone(this.saved),
      save: (config) => {
        this.saved = structuredClone(config);
      },
      readProjectFile: (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'),
      withFile: async (name, contents, use) => {
        this.files[name] = contents;
        await use(name);
        if (name === 'secrets.json') this.secrets = { ...this.secrets, ...JSON.parse(contents) };
      },
    };
  }
}

const changes = (account: Account) =>
  account.commands.filter((command) => !/list|whoami/.test(command));

describe('npm run deploy', () => {
  it('installs Dayline the first time', async () => {
    const account = new Account();
    account.refuse.push('Store the data only');
    await account.deploy();
    assert.deepEqual(changes(account), [
      'd1 create dayline',
      'kv namespace create dayline-files',
      'd1 migrations apply DB --remote --force --config wrangler.live.json',
      'deploy --config wrangler.live.json --secrets-file secrets.json',
    ]);
    const { saved, secrets } = account;
    assert.equal(saved?.account_id, 'account-1');
    assert.equal(saved?.d1_databases[0]?.database_id, 'database-1');
    assert.equal(saved?.kv_namespaces[0]?.id, 'files-1');
    assert.deepEqual(saved?.routes, [{ pattern: 'portal.northlight.test', custom_domain: true }]);
    assert.equal(saved?.vars.EMAIL_FROM, 'Northlight Studio <hello@updates.northlight.test>');
    assert.equal(saved?.vars.EMAIL_MODE, 'resend');
    assert.match(secrets?.AUTH_SECRET ?? '', /^[0-9a-f]{64}$/);
    assert.equal(secrets?.RESEND_API_KEY, 're_test_key');
    assert.ok(!JSON.stringify(saved).includes('re_test_key'), 'the file has no secrets');
  });

  it('updates without questions, and keeps the secrets', async () => {
    const account = new Account();
    await account.deploy();
    const before = { ...account.secrets };
    await account.deploy();
    assert.deepEqual(account.asked, []);
    assert.deepEqual(changes(account), [
      'd1 migrations apply DB --remote --force --config wrangler.live.json',
      'deploy --config wrangler.live.json',
    ]);
    assert.deepEqual(account.secrets, before);
  });

  it('changes the settings with --edit, and keeps the storage', async () => {
    const account = new Account();
    await account.deploy();
    const secret = account.secrets?.AUTH_SECRET;
    Object.assign(account.answers, { 'Web address': 'none', 'API key': '' });
    await account.deploy(true);
    assert.equal(account.saved?.workers_dev, true);
    assert.equal(account.saved?.routes, undefined);
    assert.equal(account.databases.length, 1);
    assert.equal(account.secrets?.AUTH_SECRET, secret);
    assert.equal(account.secrets?.RESEND_API_KEY, 're_test_key');
  });

  it('takes answers by email and a GitHub token only when the person gives them', async () => {
    const account = new Account();
    await account.deploy();
    assert.deepEqual(account.saved?.ai, { binding: 'AI' });
    assert.equal(account.saved?.vars.REPLY_ADDRESS, '');
    assert.equal(account.saved?.addresses, undefined);
    assert.equal(account.secrets?.GITHUB_TOKEN, undefined);
    assert.equal(account.secrets?.LINEAR_API_KEY, undefined);

    const reply = 'reply@updates.northlight.test';
    Object.assign(account.answers, {
      'Address that turns answers': reply,
      'GitHub token': 'github_pat_test',
      'Linear key': 'lin_api_test',
    });
    await account.deploy(true);
    assert.equal(account.saved?.vars.REPLY_ADDRESS, reply);
    assert.deepEqual(account.saved?.addresses, [reply]);
    assert.equal(account.secrets?.GITHUB_TOKEN, 'github_pat_test');
    assert.equal(account.secrets?.LINEAR_API_KEY, 'lin_api_test');
    assert.doesNotMatch(JSON.stringify(account.saved), /github_pat_test|lin_api_test/);

    // An empty list removes the rule in Email Routing.
    account.answers['Address that turns answers'] = 'none';
    await account.deploy(true);
    assert.equal(account.saved?.vars.REPLY_ADDRESS, '');
    assert.deepEqual(account.saved?.addresses, []);
  });

  it('changes nothing when the person says no', async () => {
    const account = new Account();
    account.refuse = ['Put Dayline online'];
    await assert.rejects(account.deploy(), /Nothing was changed/);
    assert.deepEqual(changes(account), []);
    assert.equal(account.saved, null);
  });

  it('continues after a run that stopped', async () => {
    const account = new Account();
    account.failAt = 'kv namespace create';
    await assert.rejects(account.deploy(), /No connection/);
    account.failAt = '';
    await account.deploy();
    assert.equal(account.databases.length, 1);
    assert.equal(account.namespaces.length, 1);
    assert.ok(account.secrets?.RESEND_API_KEY);
  });

  it('does not take a database that is already there without a yes', async () => {
    const account = new Account();
    account.databases.push({ name: 'dayline', uuid: 'other' });
    account.refuse = ['Your account already has a database'];
    await assert.rejects(account.deploy(), /Nothing was changed in that database/);
    assert.deepEqual(changes(account), []);
  });

  it('warns before it replaces an app with the same name', async () => {
    const account = new Account();
    account.secrets = {};
    account.refuse = ['Put Dayline online'];
    await assert.rejects(account.deploy());
    assert.match(account.said.join('\n'), /already has an app with the name "dayline"/);
  });

  it('refuses test settings in the saved file', async () => {
    const account = new Account();
    await account.deploy();
    Object.assign(account.saved?.vars ?? {}, { EMAIL_MODE: 'log', OWNER_EMAIL: 'maya@a.example' });
    await assert.rejects(account.deploy(), /OWNER_EMAIL[\s\S]*EMAIL_MODE/);
    assert.deepEqual(changes(account), []);
  });

  it('signs in first, and asks which account to use', async () => {
    const account = new Account();
    account.loggedIn = false;
    account.accounts.push({ id: 'account-2', name: 'Second' });
    account.answers['Which Cloudflare account'] = '2';
    await account.deploy();
    assert.ok(account.commands.includes('login'));
    assert.equal(account.saved?.account_id, 'account-2');
  });

  it('adds no demo data unless the person says yes', async () => {
    const account = new Account();
    await account.deploy();
    assert.ok(!account.commands.some((command) => command.startsWith('d1 execute')));
    assert.equal(account.files['demo.sql'], undefined);
  });

  it('adds demo data to a new installation, with the real owner', async () => {
    const account = new Account();
    account.refuse = [];
    account.answers['Your name'] = "Ana O'Neil";
    await account.deploy();
    assert.match(account.files['demo.sql'] ?? '', /'agency', 'Ana O''Neil', 'Northlight Studio'/);
    assert.ok(!account.files['demo.sql']?.includes('Maya Rao'));
    assert.ok(!/^\s*(DELETE|DROP)/m.test(account.files['demo.sql'] ?? ''), 'it deletes nothing');
  });

  it('never asks about demo data again, also with --edit', async () => {
    const account = new Account();
    await account.deploy();
    await account.deploy(true);
    assert.ok(!account.asked.some((text) => text.startsWith('Add demo')));
  });

  it('adds no demo data to a database with customers or projects', async () => {
    const account = new Account();
    account.refuse = [];
    account.rows = [{ total: 1 }];
    await account.deploy();
    assert.equal(account.files['demo.sql'], undefined);
  });

  it('removes the demo data and its files on request', async () => {
    const account = new Account();
    await account.deploy();
    account.rows = [{ id: 'file-1' }];
    await account.removeDemo();
    assert.deepEqual(changes(account).slice(-2), [
      'kv key delete file-1 --binding FILES --remote --config wrangler.live.json',
      'd1 execute DB --remote --yes --file seed/clear-demo.sql --config wrangler.live.json',
    ]);
  });

  it('keeps the data in the European Union on request', async () => {
    const account = new Account();
    await account.deploy();
    assert.ok(account.commands.includes('d1 create dayline --jurisdiction eu'));
    assert.ok(account.commands.includes('kv namespace create dayline-files --jurisdiction eu'));
    assert.equal(account.asked.filter((text) => text.startsWith('Store the data')).length, 1);
  });
});

it('writes names with special characters into the demo data', () => {
  const sql = "'agency', 'Maya Rao', 'Northlight Studio'";
  assert.equal(demoFor(sql, "$& O'Neil", 'A'), "'agency', '$& O''Neil', 'A'");
});

describe('settings file', () => {
  it('takes new settings from the code and keeps the choices', () => {
    const saved = mergeConfig(base(), null);
    saved.vars.AGENCY_NAME = 'Northlight Studio';
    const next = { ...base(), compatibility_date: '2027-01-01' };
    next.vars.NEW_SETTING = 'on';
    const merged = mergeConfig(next, saved);
    assert.equal(merged.vars.AGENCY_NAME, 'Northlight Studio');
    assert.equal(merged.vars.NEW_SETTING, 'on');
    assert.equal((merged as typeof next).compatibility_date, '2027-01-01');
  });

  it('reads comments, but not inside text', () => {
    assert.deepEqual(parseJsonc('{ // one\n "a": "https://x" /* two */ }'), { a: 'https://x' });
  });

  it('checks names', () => {
    assert.ok(isAppName('dayline-2') && !isAppName('Day line') && !isAppName('-a'));
    assert.ok(isDomain('portal.northlight.test'));
    for (const name of ['https://a.test', 'a.test/x', 'portal.example.com', 'local'])
      assert.ok(!isDomain(name), name);
    assert.equal(sender('A. "B", C', 'a@b.test'), '"A. B, C" <a@b.test>');
  });
});
