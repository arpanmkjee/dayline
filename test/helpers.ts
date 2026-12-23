import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { vi } from 'vitest';
import { app } from '../src/app';
import { createSession } from '../src/auth/sessions';
import { createCustomer } from '../src/customers/repository';
import type { Bindings } from '../src/env';
import { createProject } from '../src/projects/repository';

export const ORIGIN = 'https://dayline.example';

/** A small browser: it keeps cookies and sends forms like a real one. */
export class Browser {
  readonly cookies = new Map<string, string>();

  constructor(private readonly overrides: Partial<Bindings> = {}) {}

  async request(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('Cookie', [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '));
    const context = createExecutionContext();
    const response = await app.fetch(
      new Request(ORIGIN + path, { redirect: 'manual', ...init, headers }),
      { ...env, ...this.overrides },
      context,
    );
    await waitOnExecutionContext(context);
    for (const line of response.headers.getSetCookie()) {
      const [pair = ''] = line.split(';');
      const [name = '', value = ''] = pair.split('=');
      if (line.includes('Max-Age=0')) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return response;
  }

  get(path: string) {
    return this.request(path);
  }

  post(path: string, fields: Record<string, string> | [string, string][] = {}) {
    return this.request(path, {
      method: 'POST',
      headers: { Origin: ORIGIN },
      body: new URLSearchParams(fields),
    });
  }
}

/** Catches emails instead of sending them. */
export function catchEmails() {
  const emails: { from: string; to: string; subject: string; text: string }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    emails.push(JSON.parse(String(init?.body)));
    return new Response('{}');
  });
  return {
    emails,
    lastCode: () => emails.at(-1)?.text.match(/\d{6}/)?.[0] ?? 'no email',
  };
}

async function browserFor(userId: string): Promise<Browser> {
  const browser = new Browser();
  browser.cookies.set('__Host-dayline_session', await createSession(env.DB, userId));
  return browser;
}

export async function signInOwner(): Promise<Browser> {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO users (id, role, customer_id, name, email, created_at)
     VALUES (?, 'agency', NULL, 'Maya Rao', ?, 0)`,
  )
    .bind(id, env.OWNER_EMAIL)
    .run();
  return browserFor(id);
}

export async function signInPerson(email: string): Promise<Browser> {
  const user = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  if (!user) throw new Error(`There is no user ${email}.`);
  return browserFor(user.id);
}

export async function addCustomer(company: string, email: string): Promise<string> {
  await createCustomer(env.DB, company, { name: `Contact at ${company}`, email });
  const row = await env.DB.prepare('SELECT customer_id FROM users WHERE email = ?')
    .bind(email)
    .first<{ customer_id: string }>();
  return row?.customer_id as string;
}

export const addProject = (name: string, customerId: string | null = null) =>
  createProject(
    env.DB,
    { name, summary: `Summary of ${name}`, startDate: '2027-01-06', dayCount: 21 },
    customerId,
  );

export const count = async (table: string) =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())?.n;
