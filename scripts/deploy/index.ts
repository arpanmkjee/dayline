/**
 * Puts Dayline on your own Cloudflare account, or updates it.
 *
 *   npm run deploy             the first time, it asks for the settings
 *   npm run deploy -- --edit   asks for the settings again
 *   npm run deploy -- --remove-demo   removes the demo data
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseJsonc } from './config.ts';
import { CONFIG_FILE, deploy, type Question, removeDemo, Stop, type Tools } from './deploy.ts';

const root = join(import.meta.dirname, '../..');
const configPath = join(root, CONFIG_FILE);

function wrangler(args: string[], accountId: string | undefined, show: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [join(root, 'node_modules/wrangler/bin/wrangler.js'), ...args],
      {
        cwd: root,
        env: { ...process.env, ...(accountId && { CLOUDFLARE_ACCOUNT_ID: accountId }) },
        stdio: show ? 'inherit' : ['ignore', 'pipe', 'pipe'],
      },
    );
    let output = '';
    let errors = '';
    child.stdout?.on('data', (data) => {
      output += data;
    });
    child.stderr?.on('data', (data) => {
      errors += data;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(output);
      else reject(new Stop(`"wrangler ${args.join(' ')}" did not work.\n${errors}${output}`));
    });
  });
}

/** Asks one question. For a secret, the terminal does not show what you type. */
async function readLine(text: string, secret = false): Promise<string> {
  if (!process.stdin.isTTY) throw new Stop('Run this command in a terminal: it has questions.');
  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  });
  const terminal = createInterface({ input: process.stdin, output, terminal: true });
  const cancel = new AbortController();
  terminal.on('SIGINT', () => cancel.abort());
  try {
    const answer = terminal.question(text, { signal: cancel.signal });
    hidden = secret;
    return (await answer).trim();
  } catch (error) {
    if (cancel.signal.aborted) throw new Stop('\nStopped.');
    throw error;
  } finally {
    terminal.close();
    if (secret) process.stdout.write('\n');
  }
}

async function ask({ text, initial, secret, check }: Question): Promise<string> {
  while (true) {
    const answer =
      (await readLine(`${text}${initial ? ` (${initial})` : ''}: `, secret)) || initial;
    const problem = check?.(answer ?? '');
    if (!problem) return answer ?? '';
    console.log(problem);
  }
}

const tools: Tools = {
  say: (text) => console.log(text),
  ask,
  confirm: async (text) => /^y(es)?$/i.test(await readLine(`${text} (y/N): `)),
  read: (args, accountId) => wrangler(args, accountId, false),
  run: async (args, accountId) => {
    await wrangler(args, accountId, true);
  },
  loadSaved: () => (existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')) : null),
  save: (config) => writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`),
  readProjectFile: (path) => readFileSync(join(root, path), 'utf8'),
  async withFile(name, contents, use) {
    // Only this user can open the folder.
    const folder = mkdtempSync(join(tmpdir(), 'dayline-'));
    try {
      const path = join(folder, name);
      writeFileSync(path, contents, { mode: 0o600 });
      await use(path);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  },
};

try {
  const base = parseJsonc(readFileSync(join(root, 'wrangler.jsonc'), 'utf8'));
  if (process.argv.includes('--remove-demo')) await removeDemo(tools, base);
  else await deploy(tools, base, process.argv.includes('--edit'));
} catch (error) {
  console.error(error instanceof Stop ? `\n${error.message}` : error);
  process.exitCode = 1;
}
