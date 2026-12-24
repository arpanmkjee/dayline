import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addCustomer,
  addProject,
  type Browser,
  catchEmails,
  count,
  ORIGIN,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';
const JONAS = 'jonas@fernfold.test';
const MINUTE = 60_000;

describe('email notices', () => {
  let mail: ReturnType<typeof catchEmails>;
  let owner: Browser;
  let lina: Browser;
  let path: string;

  const publish = (action = 'publish', project = path) =>
    owner.post(`${project}/updates`, { title: 'Checkout works', body: 'The secret text.', action });
  const firstUpdate = async () =>
    (await env.DB.prepare('SELECT id FROM updates').first<{ id: string }>())?.id as string;
  const comment = async (browser: Browser, text: string) =>
    browser.post(`${path}/updates/${await firstUpdate()}/comments`, { comment: text });

  beforeEach(async () => {
    mail = catchEmails();
    const fern = await addCustomer('Fern & Fold', LINA);
    await addCustomer('Harbor Clinic', 'omar@harborclinic.test');
    owner = await signInOwner();
    await owner.post(`/customers/${fern}/people`, { person: 'Jonas Weber', email: JONAS });
    path = `/projects/${await addProject('Online shop relaunch', fern)}`;
    mail.emails.length = 0;
    mail.keys.length = 0;
    lina = await signInPerson(LINA);
  });

  it('go to every person at the customer, one email each, and to nobody else', async () => {
    const response = await publish();
    expect(response.headers.get('Location')).toBe(`${path}?notice=update-published`);
    expect(mail.emails.map(({ to }) => to).sort()).toEqual([JONAS, LINA]);
    const [email] = mail.emails;
    expect(email?.subject).toBe('Online shop relaunch: Checkout works');
    expect(email?.text).toMatch(
      new RegExp(`${ORIGIN}/p/[0-9a-f]{32}/updates/${await firstUpdate()}\n`),
    );
    expect(mail.keys).toEqual([`update-${await firstUpdate()}/0`]);
  });

  it('never contain the text of an update or a comment', async () => {
    await publish();
    await comment(lina, 'My private question');
    expect(mail.emails).toHaveLength(3);
    const all = JSON.stringify(mail.emails);
    expect(all).not.toContain('secret text');
    expect(all).not.toContain('private question');
  });

  it('contain the text of an update when the project says so, but no comment', async () => {
    const id = path.split('/').at(-1);
    await owner.post(`${path}/edit`, {
      name: 'Online shop relaunch',
      summary: 'A faster shop.',
      start: '2027-01-06',
      days: '21',
      customer: String(
        await env.DB.prepare('SELECT customer_id FROM projects WHERE id = ?')
          .bind(id)
          .first('customer_id'),
      ),
      emailText: 'on',
      remind: '0',
    });
    expect(await (await owner.get(`${path}/updates/new`)).text()).toContain('the text of this');
    await publish();
    expect(mail.emails[0]?.text).toContain('Checkout works\n\nThe secret text.\n');
    await comment(lina, 'My private question');
    expect(JSON.stringify(mail.emails)).not.toContain('private question');
  });

  it('are not sent for a draft, and are sent once when it is published', async () => {
    await publish('draft');
    expect(mail.emails).toHaveLength(0);
    const edit = `${path}/updates/${await firstUpdate()}/edit`;
    const values = { title: 'Checkout works', body: 'Ready.' };
    await owner.post(edit, { ...values, action: 'draft' });
    expect(mail.emails).toHaveLength(0);
    await owner.post(edit, { ...values, action: 'publish' });
    expect(mail.emails).toHaveLength(2);
    await owner.post(edit, { ...values, action: 'publish' });
    expect(mail.emails).toHaveLength(2);
  });

  it('tell the agency when a project has nobody to email', async () => {
    const response = await publish('publish', `/projects/${await addProject('Internal')}`);
    expect(response.headers.get('Location')).toContain('notice=update-published-unseen');
    expect(mail.emails).toHaveLength(0);
  });

  it('tell the agency when they were not sent, and keep the update', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 429 }));
    const response = await publish();
    expect(response.headers.get('Location')).toContain('notice=update-published-no-email');
    expect(await (await lina.get(path)).text()).toContain('Checkout works');
  });

  it('go to the owner for a comment, and to the customer for an answer', async () => {
    await publish();
    mail.emails.length = 0;
    await comment(lina, 'Can we add a gift note?');
    expect(mail.emails.map(({ to }) => to)).toEqual([env.OWNER_EMAIL]);
    expect(mail.emails[0]?.subject).toBe(
      'Online shop relaunch: new comment from Contact at Fern & Fold',
    );
    mail.emails.length = 0;
    await comment(owner, 'Yes.');
    expect(mail.emails.map(({ to }) => to).sort()).toEqual([JONAS, LINA]);
  });

  it('come once for comments that follow each other closely', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    await publish();
    mail.emails.length = 0;
    for (const text of ['One', 'Two', 'Three']) await comment(lina, text);
    expect(await count('comments')).toBe(3);
    expect(mail.emails).toHaveLength(1);
    vi.setSystemTime(Date.now() + 11 * MINUTE);
    await comment(lina, 'Much later');
    expect(mail.emails).toHaveLength(2);
  });

  describe('for a new person', () => {
    const ELLEN = 'ellen@oakstreet.test';
    const add = () =>
      owner.post('/customers', { company: 'Oak Street', person: 'Ellen Park', email: ELLEN });
    const ellen = async () => {
      const row = await env.DB.prepare(
        `SELECT '/customers/' || customer_id || '/people/' || user_id AS path FROM memberships
         JOIN users ON users.id = user_id WHERE email = ?`,
      )
        .bind(ELLEN)
        .first<{ path: string }>();
      return row?.path as string;
    };

    it('invite them, with the address for the sign-in', async () => {
      const response = await add();
      expect(response.headers.get('Location')).toBe('/customers?notice=customer-added');
      expect(mail.emails).toHaveLength(1);
      expect(mail.emails[0]).toMatchObject({
        to: ELLEN,
        subject: 'Northlight Studio opened a project page for Oak Street',
      });
      expect(mail.emails[0]?.text).toContain(`${ORIGIN}/projects\n`);
      expect(mail.emails[0]?.text).not.toMatch(/\d{6}/);
    });

    it('can be sent again, also after a failure', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(fetch).mockResolvedValueOnce(new Response('{}', { status: 429 }));
      expect((await add()).headers.get('Location')).toContain('invitation-not-sent');
      const again = await owner.post(`${await ellen()}/invite`);
      expect(again.headers.get('Location')).toBe('/customers?notice=invited');
      expect(mail.emails.map(({ to }) => to)).toEqual([ELLEN]);
      const other = `/customers/${crypto.randomUUID()}/people/${(await ellen()).split('/').at(-1)}`;
      expect((await owner.post(`${other}/invite`)).status).toBe(404);
    });
  });

  it('do not stop a comment when they cannot be sent', async () => {
    await publish();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    expect((await comment(lina, 'Hello')).status).toBe(303);
    expect(await count('comments')).toBe(1);
  });
});
