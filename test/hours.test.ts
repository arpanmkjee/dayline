import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { findVisibleProject } from '../src/projects/repository';
import { parseHours } from '../src/updates/hours';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';

describe('hours', () => {
  let owner: Browser;
  let lina: Browser;
  let customer: string;
  let project: string;
  let path: string;

  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  /** Saves the project form. Without "on", the switch is off, like in a browser. */
  const edit = (hours: { showHours?: 'on'; agreedHours?: string }) =>
    owner.post(`${path}/edit`, {
      name: 'Shop support',
      summary: 'Help with the shop.',
      start: '2027-01-06',
      days: '21',
      remind: '3',
      customer,
      ...hours,
    });
  const write = (title: string, hours: string, action = 'publish') =>
    owner.post(`${path}/updates`, { title, body: 'Text', hours, action });
  const saved = async (title: string) =>
    env.DB.prepare('SELECT id, hours FROM updates WHERE title = ?')
      .bind(title)
      .first<{ id: string; hours: number | null }>();

  beforeEach(async () => {
    catchEmails();
    customer = await addCustomer('Fern & Fold', LINA);
    project = await addProject('Shop support', customer);
    path = `/projects/${project}`;
    owner = await signInOwner();
    lina = await signInPerson(LINA);
  });

  it('are off for a new project, and then nobody sees or saves them', async () => {
    expect(await html(owner, `${path}/updates/new`)).not.toContain('name="hours"');
    await write('Search works', '3');
    expect((await saved('Search works'))?.hours).toBeNull();
    for (const browser of [owner, lina]) expect(await html(browser)).not.toMatch(/hours/i);
  });

  it('show one line with the agreed total, and the hours of each update', async () => {
    await edit({ showHours: 'on', agreedHours: '20' });
    expect(await html(lina)).toContain('0 of 20 hours used');
    await write('Search works', '2.5');
    await write('Checkout works', '3,25');
    await write('Small text changes', '');
    const page = await html(lina);
    expect(page).toContain('<summary>5.75 of 20 hours used</summary>');
    const id = (await saved('Checkout works'))?.id;
    expect(page).toMatch(
      new RegExp(`<a href="#update-${id}" dir="auto">Checkout works</a><span[^>]*>3.25 h</span>`),
    );
    expect(page.match(/class="row-end">[\d.]+ h</g)).toHaveLength(2);
  });

  it('make sense without an agreed total', async () => {
    await edit({ showHours: 'on' });
    expect(await html(lina)).not.toContain('class="hours"');
    await write('Search works', '1');
    expect(await html(lina)).toContain('1 hour so far');
    await write('Checkout works', '0.2');
    expect(await html(lina)).toContain('1.2 hours so far');
  });

  it('do not count a draft until it is published', async () => {
    await edit({ showHours: 'on', agreedHours: '20' });
    await write('Search works', '4', 'draft');
    for (const browser of [owner, lina]) expect(await html(browser)).toContain('0 of 20 hours');
    const { id } = (await saved('Search works')) as { id: string };
    const values = { title: 'Search works', body: 'Text', hours: '5', action: 'publish' };
    await owner.post(`${path}/updates/${id}/edit`, values);
    expect(await html(lina)).toContain('5 of 20 hours used');
  });

  it('come back when the switch is on again', async () => {
    await edit({ showHours: 'on', agreedHours: '20' });
    await write('Search works', '4');
    await edit({ agreedHours: '20' });
    expect(await html(lina)).not.toMatch(/hours/i);
    const { id } = (await saved('Search works')) as { id: string };
    await owner.post(`${path}/updates/${id}/edit`, { title: 'Search works', body: 'New text' });
    await edit({ showHours: 'on', agreedHours: '20' });
    expect(await html(lina)).toContain('4 of 20 hours used');
  });

  it('stay behind the sign-in for a visitor with the public link', async () => {
    const viewer = { role: 'agency', userId: '', isOwner: true } as const;
    const token = (await findVisibleProject(env.DB, viewer, project))?.shareToken;
    const visitor = new Browser();
    expect(await html(visitor, `/p/${token}`)).not.toContain('Sign in to see the hours');
    await edit({ showHours: 'on', agreedHours: '37' });
    await write('Search works', '4.75');
    const page = await html(visitor, `/p/${token}`);
    expect(page).toContain(`<a href="${path}">Sign in to see the hours</a>`);
    expect(page).not.toContain('37');
    expect(page).not.toContain('4.75');
  });

  it('can be added by a team member', async () => {
    await edit({ showHours: 'on' });
    const sam = await signInMember('sam@northlight.test', project);
    expect(await html(sam, `${path}/updates/new`)).toContain('name="hours"');
    const values = { title: 'Search works', body: 'Text', hours: '2', action: 'publish' };
    await sam.post(`${path}/updates`, values);
    expect(await html(lina)).toContain('2 hours so far');
  });

  it('use the numbers of the language of the customer', async () => {
    await edit({ showHours: 'on', agreedHours: '20' });
    await write('Suche', '2.5');
    await lina.post('/settings', { language: 'de' });
    expect(await html(lina)).toContain('2,5 von 20 Stunden verbraucht');
    await lina.post('/settings', { language: 'ar' });
    expect(await html(lina)).toContain('الساعات المستخدمة: 2.5 من 20');
  });

  it.each(['0', '-1', '1001', '2.555', '1:30', 'two', '1e2'])(
    'refuse "%s", and keep what was typed',
    async (hours) => {
      expect(parseHours(hours)).toBeNull();
      expect((await edit({ showHours: 'on', agreedHours: hours })).status).toBe(422);
      await edit({ showHours: 'on' });
      const response = await write('Search works', hours);
      expect(response.status).toBe(422);
      const page = await response.text();
      expect(page).toContain('Enter a number up to 1000');
      expect(page).toContain(`value="${hours}"`);
      expect(await saved('Search works')).toBeNull();
    },
  );
});
