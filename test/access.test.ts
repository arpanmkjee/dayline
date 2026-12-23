import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { addCustomer, addProject, Browser, count, signInOwner, signInPerson } from './helpers';

/**
 * Who can use each route. A new route fails the first test below until it is
 * added here, so nobody can forget to decide who may use it.
 */
const ROUTES: Record<string, 'everyone' | 'signed in' | 'agency'> = {
  'GET /': 'everyone',
  'GET /sign-in': 'everyone',
  'POST /sign-in': 'everyone',
  'GET /sign-in/code': 'everyone',
  'POST /sign-in/code': 'everyone',
  'POST /sign-out': 'everyone',
  'GET /projects': 'signed in',
  'GET /projects/:id': 'signed in',
  'GET /projects/new': 'agency',
  'POST /projects': 'agency',
  'GET /projects/:id/edit': 'agency',
  'POST /projects/:id/edit': 'agency',
  'GET /customers': 'agency',
  'POST /customers': 'agency',
  'POST /customers/:id/access': 'agency',
  'POST /customers/:id/people': 'agency',
  'POST /customers/:id/people/:personId/remove': 'agency',
};

const routesFor = (access: string) =>
  Object.keys(ROUTES).filter((route) => ROUTES[route] === access);

describe('access rules', () => {
  let fern: string;
  let harbor: string;
  let shop: string;
  let booking: string;
  let lina: Browser;

  beforeEach(async () => {
    fern = await addCustomer('Fern & Fold', 'lina@fernfold.example');
    harbor = await addCustomer('Harbor Clinic', 'omar@harborclinic.example');
    shop = await addProject('Online shop relaunch', fern);
    booking = await addProject('Appointment booking', harbor);
    lina = await signInPerson('lina@fernfold.example');
  });

  /** Sends a request that would work for the agency, with Lina's own ids. */
  const send = async (browser: Browser, route: string) => {
    const [method, pattern = ''] = route.split(' ');
    const person = await env.DB.prepare('SELECT id FROM users WHERE customer_id = ?')
      .bind(fern)
      .first<{ id: string }>();
    const path = pattern
      .replace(':personId', person?.id ?? '')
      .replace(':id', pattern.startsWith('/customers') ? fern : shop);
    if (method === 'GET') return browser.get(path);
    return browser.post(path, [
      ['name', 'Changed'],
      ['summary', 'Changed'],
      ['start', '2027-01-01'],
      ['days', '5'],
      ['company', 'Changed'],
      ['person', 'Changed'],
      ['email', 'changed@example.com'],
      ['project', booking],
    ]);
  };

  const snapshot = async () =>
    JSON.stringify(
      (
        await env.DB.batch(
          ['customers', 'users', 'projects', 'project_customers'].map((table) =>
            env.DB.prepare(`SELECT * FROM ${table}`),
          ),
        )
      ).map(({ results }) => results),
    );

  it('are decided for every route', () => {
    const registered = app.routes
      .filter(({ method }) => method !== 'ALL')
      .map(({ method, path }) => `${method} ${path.replace(/\{.*?\}(?=\/|$)/g, '')}`);
    expect([...new Set(registered)].sort()).toEqual(Object.keys(ROUTES).sort());
  });

  it.each([...routesFor('signed in'), ...routesFor('agency')])(
    'send a signed-out person to sign in: %s',
    async (route) => {
      const before = await snapshot();
      const response = await send(new Browser(), route);
      expect(response.status).toBe(303);
      expect(response.headers.get('Location')).toBe('/sign-in');
      expect(await snapshot()).toBe(before);
    },
  );

  it.each(routesFor('agency'))('stop a customer: %s', async (route) => {
    const before = await snapshot();
    expect((await send(lina, route)).status).toBe(404);
    expect(await snapshot()).toBe(before);
  });

  it.each(routesFor('agency'))('let the agency through: %s', async (route) => {
    expect((await send(await signInOwner(), route)).status).toBeLessThan(400);
  });

  it('show a customer only the projects of their company', async () => {
    const list = await (await lina.get('/projects')).text();
    expect(list).toContain('Online shop relaunch');
    expect(list).not.toContain('Appointment booking');
    expect(list).not.toContain(booking);
    expect((await lina.get(`/projects/${shop}`)).status).toBe(200);
  });

  it('answer the same for a hidden project and a missing one', async () => {
    const hidden = await lina.get(`/projects/${booking}`);
    const missing = await lina.get(`/projects/${crypto.randomUUID()}`);
    expect([hidden.status, missing.status]).toEqual([404, 404]);
    expect(await hidden.text()).toBe(await missing.text());
  });

  it('do not show a customer which other companies share the project', async () => {
    await env.DB.prepare('INSERT INTO project_customers VALUES (?, ?)').bind(shop, harbor).run();
    for (const path of ['/projects', `/projects/${shop}`]) {
      const page = await (await lina.get(path)).text();
      expect(page).not.toContain('Harbor Clinic');
      expect(page).not.toContain('/edit');
      expect(page).not.toContain('/customers');
    }
  });

  it('show the agency every project, with its companies', async () => {
    const list = await (await (await signInOwner()).get('/projects')).text();
    for (const text of ['Online shop relaunch', 'Appointment booking', 'Fern &amp; Fold']) {
      expect(list).toContain(text);
    }
  });

  it('take effect at once when the agency closes a project', async () => {
    const owner = await signInOwner();
    await owner.post(`/customers/${fern}/access`);
    expect((await lina.get(`/projects/${shop}`)).status).toBe(404);
    await owner.post(`/customers/${fern}/access`, { project: booking });
    expect((await lina.get(`/projects/${booking}`)).status).toBe(200);
  });

  it('sign a removed person out at once', async () => {
    const owner = await signInOwner();
    await send(owner, 'POST /customers/:id/people/:personId/remove');
    expect((await lina.get('/projects')).headers.get('Location')).toBe('/sign-in');
    expect(await count('sessions')).toBe(1);
  });

  it('cannot be passed with a role that does not fit', async () => {
    const insert = (role: string, customerId: string | null) =>
      env.DB.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, 0)')
        .bind('x', role, customerId, 'X', 'x@example.com')
        .run();
    await expect(insert('customer', null)).rejects.toThrow('CHECK');
    await expect(insert('agency', fern)).rejects.toThrow('CHECK');
  });
});
