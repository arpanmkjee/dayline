import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addCustomer,
  addProject,
  type Browser,
  catchEmails,
  count,
  signInOwner,
  signInPerson,
} from './helpers';

const PROJECT = {
  name: 'Online shop relaunch',
  summary: 'A faster shop.',
  start: '2027-01-06',
  days: '21',
  customer: '',
  remind: '3',
};

describe('the agency', () => {
  let owner: Browser;

  beforeEach(async () => {
    catchEmails();
    owner = await signInOwner();
  });

  it('adds a project and opens it to the chosen customer', async () => {
    const customer = await addCustomer('Fern & Fold', 'lina@fernfold.test');
    const response = await owner.post('/projects', { ...PROJECT, customer });
    const page = await owner.get(response.headers.get('Location') as string);
    const html = await page.text();
    expect(html).toContain('Project added.');
    expect(html).toContain('Online shop relaunch');
    const lina = await signInPerson('lina@fernfold.test');
    expect(await (await lina.get('/projects')).text()).toContain('Online shop relaunch');
  });

  it('adds a project without a customer', async () => {
    await owner.post('/projects', PROJECT);
    expect(await (await owner.get('/projects')).text()).toContain('No customer yet');
  });

  it.each([
    ['name', '', 'Enter a project name.'],
    ['name', 'x'.repeat(91), 'Use 90 characters or fewer.'],
    ['summary', ' ', 'Enter a short summary.'],
    ['start', '2027-02-31', 'Enter the first day of the project.'],
    ['days', '0', 'Enter a number of days from 1 to 730, or leave this empty.'],
    ['days', '731', 'Enter a number of days from 1 to 730, or leave this empty.'],
    ['days', '1e1', 'Enter a number of days from 1 to 730, or leave this empty.'],
    ['remind', '4', 'Choose from the list.'],
    ['customer', 'nobody', 'Choose a customer from the list.'],
  ])('sees an error when the project %s is "%s"', async (field, value, message) => {
    const response = await owner.post('/projects', { ...PROJECT, [field]: value });
    expect(response.status).toBe(422);
    const html = await response.text();
    expect(html).toContain(message);
    expect(html).toContain('aria-invalid="true"');
    expect(await count('projects')).toBe(0);
  });

  it.each([
    ['180', 180],
    ['', null],
  ])('adds a long project, with "%s" days', async (days, dayCount) => {
    const response = await owner.post('/projects', { ...PROJECT, days });
    expect(response.status).toBe(303);
    const row = await env.DB.prepare('SELECT day_count FROM projects').first();
    expect(row).toEqual({ day_count: dayCount });
    const path = response.headers.get('Location')?.split('?')[0];
    const form = await (await owner.get(`${path}/edit`)).text();
    expect(form).toMatch(new RegExp(`name="days"[^>]*value="${days}"`));
  });

  it('lists the projects of each customer', async () => {
    await addProject('Online shop', await addCustomer('Fern & Fold', 'lina@fernfold.test'));
    expect(await (await owner.get('/customers')).text()).toContain('>Online shop</a>');
  });

  it('edits a project', async () => {
    const id = await addProject('Old name');
    const response = await owner.post(`/projects/${id}/edit`, { ...PROJECT, name: 'New name' });
    expect(response.headers.get('Location')).toBe(`/projects/${id}?notice=project-saved`);
    expect(await (await owner.get(`/projects/${id}`)).text()).toContain('New name');
  });

  it('cannot edit a project that does not exist', async () => {
    const response = await owner.post(`/projects/${crypto.randomUUID()}/edit`, PROJECT);
    expect(response.status).toBe(404);
  });

  it('adds a customer with a contact person', async () => {
    const fields = {
      company: 'Fern & Fold',
      person: 'Lina Haddad',
      email: 'lina@fernfold.test',
    };
    const response = await owner.post('/customers', fields);
    const html = await (await owner.get(response.headers.get('Location') as string)).text();
    for (const text of ['Fern &amp; Fold', 'Lina Haddad', 'lina@fernfold.test']) {
      expect(html).toContain(text);
    }
  });

  it('cannot add its own email address, or a person twice', async () => {
    const id = await addCustomer('Fern & Fold', 'lina@fernfold.test');
    for (const [path, email, message] of [
      ['/customers', env.OWNER_EMAIL, 'This email address belongs to the agency.'],
      [`/customers/${id}/people`, env.OWNER_EMAIL, 'This email address belongs to the agency.'],
      [`/customers/${id}/people`, 'LINA@fernfold.test', 'already a member of this company'],
    ] as const) {
      const response = await owner.post(path, { company: 'New', person: 'Someone', email });
      expect(response.status).toBe(422);
      expect(await response.text()).toContain(message);
    }
    expect([await count('customers'), await count('memberships')]).toEqual([1, 1]);
  });

  it('adds a known person to a second company, and keeps their name', async () => {
    await addCustomer('Fern & Fold', 'lina@fernfold.test');
    const id = await addCustomer('Harbor Clinic', 'omar@harborclinic.test');
    const response = await owner.post(`/customers/${id}/people`, {
      person: 'Another name',
      email: 'LINA@fernfold.test',
    });
    expect(response.headers.get('Location')).toBe('/customers?notice=member-added');
    expect([await count('users'), await count('memberships')]).toEqual([3, 3]);
    expect(await (await owner.get('/customers')).text()).not.toContain('Another name');
  });

  it('adds and removes a second person', async () => {
    const id = await addCustomer('Fern & Fold', 'lina@fernfold.test');
    await owner.post(`/customers/${id}/people`, {
      person: 'Jonas Weber',
      email: 'jonas@fernfold.test',
    });
    const jonas = await env.DB.prepare("SELECT id FROM users WHERE name = 'Jonas Weber'").first<{
      id: string;
    }>();
    const other = await addCustomer('Harbor Clinic', 'omar@harborclinic.test');
    const wrongCompany = await owner.post(`/customers/${other}/people/${jonas?.id}/remove`);
    expect(wrongCompany.status).toBe(404);
    await owner.post(`/customers/${id}/people/${jonas?.id}/remove`);
    expect(await (await owner.get('/customers')).text()).not.toContain('Jonas Weber');
  });

  it('ignores a notice that is not known', async () => {
    const html = await (await owner.get('/projects?notice=constructor')).text();
    expect(html).not.toContain('role="status"');
  });

  it('sees names as text, never as HTML', async () => {
    await addProject('<img src=x onerror=alert(1)>');
    const html = await (await owner.get('/projects')).text();
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x');
  });
});
