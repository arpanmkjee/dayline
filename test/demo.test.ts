import { env } from 'cloudflare:test';
import { expect, it } from 'vitest';
import clearDemo from '../seed/clear-demo.sql?raw';
import demo from '../seed/demo.sql?raw';
import { sendEmails } from '../src/lib/email';
import { addCustomer, catchEmails, count } from './helpers';

/** Runs a file of statements. A line that starts with "--" is a comment. */
const run = (sql: string) =>
  env.DB.batch(
    sql
      .replace(/^--.*$/gm, '')
      .split(/;\s*$/m)
      .filter((statement) => statement.trim())
      .map((statement) => env.DB.prepare(statement)),
  );

it('starts empty, and removes only the demo data', async () => {
  for (const table of ['customers', 'projects', 'users']) expect(await count(table)).toBe(0);
  await addCustomer('Real customer', 'real@customer.test');
  await run(demo);
  expect(await count('projects')).toBe(4);
  await run(clearDemo);
  expect(await count('projects')).toBe(0);
  expect(await count('updates')).toBe(0);
  expect(await count('approval_records')).toBe(0);
  expect(await count('customers')).toBe(1);
  expect(await count('users')).toBe(1);
});

it('sends no email to the people in the demo data', async () => {
  const mail = catchEmails();
  const email = { subject: 'Hello', text: 'Hello' };
  await sendEmails(env, [
    { ...email, to: 'lina@fernfold.example' },
    { ...email, to: 'real@customer.test' },
  ]);
  await sendEmails(env, [{ ...email, to: 'lina@fernfold.example' }]);
  expect(mail.emails.map(({ to }) => to)).toEqual(['real@customer.test']);
});
