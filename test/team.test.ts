import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { addPayment } from '../src/plan/repository';
import { listTeam } from '../src/team/repository';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  count,
  ORIGIN,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';
const SAM = 'sam@northlight.test';

describe('the team', () => {
  let mail: ReturnType<typeof catchEmails>;
  let owner: Browser;
  let shop: string;
  let booking: string;

  const html = async (browser: Browser, address: string) => (await browser.get(address)).text();
  const add = (email = SAM, person = 'Sam Lee') => owner.post('/team', { person, email });
  const idOf = async (email = SAM) =>
    (await listTeam(env)).find((member) => member.email === email)?.id as string;
  const assign = async (project: string, ...ids: string[]) =>
    owner.post(
      `/projects/${project}/team`,
      ids.map((id): [string, string] => ['member', id]),
    );

  beforeEach(async () => {
    mail = catchEmails();
    shop = await addProject('Online shop', await addCustomer('Fern & Fold', LINA));
    booking = await addProject('Booking', await addCustomer('Harbor', 'omar@harborclinic.test'));
    owner = await signInOwner();
  });

  it('gets an invitation, signs in, and sees only the chosen projects', async () => {
    expect((await add()).headers.get('Location')).toBe('/team?notice=team-added');
    expect(mail.emails[0]).toMatchObject({
      to: SAM,
      subject: 'Maya Rao added you to the team of Northlight Studio',
    });
    expect(mail.emails[0]?.text).toContain(`${ORIGIN}/projects\n`);

    const sam = new Browser();
    await sam.post('/sign-in', { email: SAM });
    await sam.post('/sign-in/code', { code: mail.lastCode() });
    expect(await html(sam, '/projects')).toContain('No project is assigned to you yet.');
    await assign(shop, await idOf());
    const list = await html(sam, '/projects');
    expect(list).toContain('Online shop');
    expect(list).not.toContain('Booking');
    expect(list).not.toContain('/customers');
    expect(list).not.toContain('New project');
    expect(await html(owner, '/team')).toContain(`<a href="/projects/${shop}">Online shop</a>`);
  });

  it('works on many projects, and loses one at once', async () => {
    await add();
    await add('kim@northlight.test', 'Kim Wu');
    const [sam, kim] = [await idOf(), await idOf('kim@northlight.test')];
    await assign(shop, sam, kim);
    await assign(booking, sam);
    const browser = await signInPerson(SAM);
    expect((await browser.get(`/projects/${booking}`)).status).toBe(200);
    await assign(booking);
    expect((await browser.get(`/projects/${booking}`)).status).toBe(404);
    expect((await browser.get(`/projects/${shop}`)).status).toBe(200);
  });

  it('is shown to the customer, with the author of each message', async () => {
    await add();
    await assign(shop, await idOf());
    const sam = await signInPerson(SAM);
    const lina = await signInPerson(LINA);
    mail.emails.length = 0;
    const path = `/projects/${shop}`;
    await sam.post(`${path}/updates`, { title: 'News', body: 'Text', action: 'publish' });
    expect(mail.emails[0]?.text).toContain('Sam Lee posted an update on "Online shop"');
    const update = await env.DB.prepare('SELECT id FROM updates').first<{ id: string }>();
    const comments = `${path}/updates/${update?.id}/comments`;

    mail.emails.length = 0;
    await lina.post(comments, { comment: 'When?' });
    expect(mail.emails.map(({ to }) => to)).toEqual([env.OWNER_EMAIL, SAM]);
    mail.emails.length = 0;
    await sam.post(comments, { comment: 'Tomorrow.' });
    expect(mail.emails.map(({ to }) => to)).toEqual([LINA]);

    const page = await html(lina, path);
    expect(page).toContain('Working on this project: <strong>Maya Rao and Sam Lee</strong>');
    expect(page).toContain(', by Sam Lee');
    expect(page).toContain('<strong>Sam Lee</strong> <span>Northlight Studio</span>');
    expect(page).not.toContain(SAM);
  });

  it('sees no payment, and no way to change the project itself', async () => {
    await addPayment(env.DB, shop, {
      kind: 'part',
      label: 'Second half',
      amount: '',
      url: 'https://pay.example/',
    });
    await add();
    await assign(shop, await idOf());
    const page = await html(await signInPerson(SAM), `/projects/${shop}`);
    expect(page).toContain('Write an update');
    for (const text of [
      'Second half',
      'pay.example',
      'Edit project',
      'Mark as finished',
      'Save team',
    ])
      expect(page).not.toContain(text);
  });

  it('loses a removed person at once, but keeps their words', async () => {
    await add();
    const id = await idOf();
    await assign(shop, id);
    const sam = await signInPerson(SAM);
    await sam.post(`/projects/${shop}/updates`, { title: 'News', body: 'X', action: 'publish' });
    await owner.post(`/team/${id}/remove`);
    expect((await sam.get('/projects')).headers.get('Location')).toBe('/sign-in');
    mail.emails.length = 0;
    await new Browser().post('/sign-in', { email: SAM });
    expect(mail.emails).toEqual([]);
    expect([await count('team_members'), await count('project_team')]).toEqual([0, 0]);
    expect(await html(owner, `/projects/${shop}`)).toContain(', by Sam Lee');
  });

  it.each([
    [LINA, 'belongs to a customer'],
    [env.OWNER_EMAIL.toUpperCase(), 'This is your own address.'],
    [SAM, 'already in your team'],
    ['no address', 'Enter an email address'],
  ])('refuses %s', async (email, message) => {
    await add();
    const response = await add(email);
    expect(response.status).toBe(422);
    expect(await response.text()).toContain(message);
    expect(await count('team_members')).toBe(1);
  });

  it('cannot also be a customer', async () => {
    await add();
    const response = await owner.post('/customers', { company: 'X', person: 'Sam', email: SAM });
    expect(response.status).toBe(422);
    expect(await response.text()).toContain('This email address belongs to the agency.');
  });

  it('gives no access to an earlier owner who is not in it', async () => {
    const changed = new Browser({ OWNER_EMAIL: 'new@northlight.test' });
    for (const [name, value] of owner.cookies) changed.cookies.set(name, value);
    expect((await changed.get('/projects')).headers.get('Location')).toBe('/sign-in');
  });
});
