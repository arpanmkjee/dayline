import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import {
  addCustomer,
  Browser,
  catchEmails,
  count,
  ORIGIN,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.example';
const MINUTE = 60_000;

/** A code that is certainly not the right one. */
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

const travel = (milliseconds: number) =>
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + milliseconds });

describe('sign in', () => {
  let mail: ReturnType<typeof catchEmails>;

  beforeEach(async () => {
    mail = catchEmails();
    await addCustomer('Fern & Fold', LINA);
  });

  it('signs a customer in with the emailed code', async () => {
    const browser = new Browser();
    const asked = await browser.post('/sign-in', { email: 'LINA@fernfold.example' });
    expect(asked.headers.get('Location')).toBe('/sign-in/code');
    expect(mail.emails).toHaveLength(1);
    expect(mail.emails[0]).toMatchObject({
      from: env.EMAIL_FROM,
      to: LINA,
      subject: 'Your sign-in code for Northlight Studio',
    });

    const signedIn = await browser.post('/sign-in/code', { code: mail.lastCode() });
    expect(signedIn.headers.get('Location')).toBe('/projects');
    const page = await browser.get('/projects');
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('Contact at Fern &amp; Fold');
  });

  it('creates the owner on the first sign-in, and only once', async () => {
    for (let i = 0; i < 2; i++) {
      const browser = new Browser();
      await browser.post('/sign-in', { email: env.OWNER_EMAIL });
      await browser.post('/sign-in/code', { code: mail.lastCode() });
      expect((await browser.get('/customers')).status).toBe(200);
    }
    const owners = await env.DB.prepare("SELECT name FROM users WHERE role = 'agency'").all();
    expect(owners.results).toEqual([{ name: 'Maya Rao' }]);
  });

  it('gives the same answer for an address without access, and sends nothing', async () => {
    const known = await new Browser().post('/sign-in', { email: LINA });
    const browser = new Browser();
    const unknown = await browser.post('/sign-in', { email: 'stranger@example.com' });
    expect(unknown.status).toBe(known.status);
    expect(unknown.headers.get('Location')).toBe(known.headers.get('Location'));
    expect(mail.emails).toHaveLength(1);
    expect((await browser.post('/sign-in/code', { code: '123456' })).status).toBe(422);
  });

  it('accepts a code only in the browser that asked for it', async () => {
    const asked = new Browser();
    await asked.post('/sign-in', { email: LINA });
    const code = mail.lastCode();
    const other = new Browser();
    await other.post('/sign-in', { email: 'stranger@example.com' });
    expect((await other.post('/sign-in/code', { code })).status).toBe(422);
    expect((await new Browser().post('/sign-in/code', { code })).headers.get('Location')).toBe(
      '/sign-in',
    );
    expect((await asked.post('/sign-in/code', { code })).status).toBe(303);
  });

  it('accepts a code only once', async () => {
    const browser = new Browser();
    await browser.post('/sign-in', { email: LINA });
    const cookies = new Map(browser.cookies);
    const code = mail.lastCode();
    expect((await browser.post('/sign-in/code', { code })).status).toBe(303);

    const replay = new Browser();
    for (const [name, value] of cookies) replay.cookies.set(name, value);
    expect((await replay.post('/sign-in/code', { code })).status).toBe(422);
  });

  it('refuses the right code after five wrong ones', async () => {
    const browser = new Browser();
    await browser.post('/sign-in', { email: LINA });
    const code = mail.lastCode();
    for (let i = 0; i < 5; i++) {
      expect((await browser.post('/sign-in/code', { code: wrong(code) })).status).toBe(422);
    }
    expect((await browser.post('/sign-in/code', { code })).status).toBe(422);
    expect(await count('sessions')).toBe(0);
  });

  it('still accepts the right code after four wrong ones', async () => {
    const browser = new Browser();
    await browser.post('/sign-in', { email: LINA });
    const code = mail.lastCode();
    for (let i = 0; i < 4; i++) await browser.post('/sign-in/code', { code: wrong(code) });
    expect((await browser.post('/sign-in/code', { code })).status).toBe(303);
  });

  it('refuses a code after ten minutes', async () => {
    const browser = new Browser();
    await browser.post('/sign-in', { email: LINA });
    const code = mail.lastCode();
    travel(10 * MINUTE + 1000);
    expect((await browser.post('/sign-in/code', { code })).status).toBe(422);
  });

  const askFrom = (address: string) =>
    new Browser().request('/sign-in', {
      method: 'POST',
      headers: { Origin: ORIGIN, 'CF-Connecting-IP': address },
      body: new URLSearchParams({ email: LINA }),
    });

  it('sends one network at most five codes in an hour, also for parallel requests', async () => {
    await Promise.all(Array.from({ length: 8 }, () => askFrom('192.0.2.1')));
    expect(mail.emails).toHaveLength(5);
    travel(61 * MINUTE);
    await askFrom('192.0.2.1');
    expect(mail.emails).toHaveLength(6);
  });

  it('does not let a stranger use up the codes of a person', async () => {
    for (let hour = 0; hour < 4; hour++) {
      await Promise.all(Array.from({ length: 6 }, () => askFrom('192.0.2.1')));
      travel(61 * MINUTE);
    }
    expect(mail.emails).toHaveLength(10);
    await askFrom('198.51.100.7');
    expect(mail.emails).toHaveLength(11);
  });

  it('counts one IPv6 home as one network', async () => {
    const homes = ['2001:db8::1', '2001:db8:0:0:9::', '2001:0db8:0:0:1:2:3:4', '2001:db8::5:6'];
    for (const address of [...homes, ...homes]) await askFrom(address);
    expect(mail.emails.length).toBe(5);
    await askFrom('2001:db8:0:1::1');
    expect(mail.emails.length).toBe(6);
  });

  it('sends one person at most ten codes in an hour, from all networks', async () => {
    for (let host = 1; host <= 12; host++) await askFrom(`192.0.2.${host}`);
    expect(mail.emails).toHaveLength(10);
  });

  it('keeps no network address in the database', async () => {
    await askFrom('192.0.2.1');
    const row = await env.DB.prepare('SELECT * FROM login_codes').first();
    expect(row?.network_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain('192.0.2.1');
  });

  it('keeps no code and no session token in the database', async () => {
    const browser = new Browser();
    await browser.post('/sign-in', { email: LINA });
    const code = mail.lastCode();
    await browser.post('/sign-in/code', { code });
    const token = browser.cookies.get('__Host-dayline_session') as string;
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    const codes = await env.DB.prepare('SELECT code_hash, browser_hash FROM login_codes').all();
    const sessions = await env.DB.prepare('SELECT token_hash FROM sessions').all();
    const stored = JSON.stringify([codes.results, sessions.results]);
    expect(stored).not.toContain(token);
    expect(codes.results[0]?.code_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('sends no code when AUTH_SECRET is missing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await new Browser({ AUTH_SECRET: '' }).post('/sign-in', { email: LINA });
    expect(mail.emails).toHaveLength(0);
    expect(log).toHaveBeenCalledOnce();
  });

  it('shows an error for a wrong address and keeps what was typed', async () => {
    const response = await new Browser().post('/sign-in', { email: '"><script>' });
    expect(response.status).toBe(422);
    const html = await response.text();
    expect(html).toContain('value="&quot;&gt;&lt;script&gt;"');
    expect(html).toContain('Enter an email address');
  });
});

describe('a link from an email', () => {
  const page = `/projects/${crypto.randomUUID()}/updates/${crypto.randomUUID()}`;

  const signInAfter = async (visit: (browser: Browser) => Promise<unknown>) => {
    const mail = catchEmails();
    await addCustomer('Fern & Fold', LINA);
    const browser = new Browser();
    await visit(browser);
    await browser.post('/sign-in', { email: LINA });
    const response = await browser.post('/sign-in/code', { code: mail.lastCode() });
    expect(browser.cookies.has('__Host-dayline_return')).toBe(false);
    return response.headers.get('Location');
  };

  it('opens its page after the sign-in', async () => {
    expect(await signInAfter((browser) => browser.get(page))).toBe(page);
  });

  it.each([
    'https://evil.example/',
    '//evil.example',
    `${page}/../../..//evil.example`,
    '/sign-out',
  ])('never leads to "%s"', async (address) => {
    const location = await signInAfter(async (browser) => {
      browser.cookies.set('__Host-dayline_return', address);
    });
    expect(location).toBe('/projects');
  });

  it('does not repeat a form that was sent without a session', async () => {
    expect(await signInAfter((browser) => browser.post(`${page}/comments`))).toBe('/projects');
  });
});

describe('sessions', () => {
  it('uses strict cookies', async () => {
    const response = await new Browser().post('/sign-in', { email: LINA });
    const cookie = response.headers.get('Set-Cookie') ?? '';
    expect(cookie).toMatch(/^__Host-dayline_sign_in=[0-9a-f]{64};/);
    for (const part of ['Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']) {
      expect(cookie).toContain(part);
    }
  });

  it('ends on the server when the person signs out', async () => {
    const browser = await signInOwner();
    const token = browser.cookies.get('__Host-dayline_session') as string;
    await browser.post('/sign-out');
    browser.cookies.set('__Host-dayline_session', token);
    expect((await browser.get('/projects')).headers.get('Location')).toBe('/sign-in');
  });

  it('ends after thirty days', async () => {
    const browser = await signInOwner();
    travel(30 * 24 * 60 * MINUTE + 1000);
    expect((await browser.get('/projects')).headers.get('Location')).toBe('/sign-in');
  });

  it('ends for the earlier owner when OWNER_EMAIL changes', async () => {
    const earlier = await signInOwner();
    const browser = new Browser({ OWNER_EMAIL: 'new@northlight.example' });
    for (const [name, value] of earlier.cookies) browser.cookies.set(name, value);
    expect((await browser.get('/projects')).headers.get('Location')).toBe('/sign-in');
  });

  it('are cleaned up every day with the old codes', async () => {
    catchEmails();
    await addCustomer('Fern & Fold', LINA);
    await new Browser().post('/sign-in', { email: LINA });
    await signInPerson(LINA);
    await worker.scheduled({} as ScheduledController, env);
    expect([await count('login_codes'), await count('sessions')]).toEqual([1, 1]);
    travel(31 * 24 * 60 * MINUTE);
    await worker.scheduled({} as ScheduledController, env);
    expect([await count('login_codes'), await count('sessions')]).toEqual([0, 0]);
  });
});

describe('every response', () => {
  it('refuses forms that another website sends', async () => {
    const browser = await signInOwner();
    const response = await browser.request('/customers', {
      method: 'POST',
      headers: { Origin: 'https://evil.example' },
      body: new URLSearchParams({ company: 'Evil', person: 'Eve', email: 'eve@evil.example' }),
    });
    expect(response.status).toBe(403);
    expect(await count('customers')).toBe(0);
  });

  it('allows no scripts from elsewhere and no caching', async () => {
    const response = await new Browser().get('/sign-in');
    expect(response.headers.get('Content-Security-Policy')).toContain(
      "default-src 'none'; script-src 'self';",
    );
    expect(response.headers.get('Strict-Transport-Security')).toBe('max-age=31536000');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.text()).toMatch(/^<!doctype html>/);
  });

  it('answers a form that cannot be read with 400', async () => {
    const response = await new Browser().request('/sign-in', {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(response.status).toBe(400);
  });
});
