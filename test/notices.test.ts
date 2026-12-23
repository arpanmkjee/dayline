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

const LINA = 'lina@fernfold.example';
const JONAS = 'jonas@fernfold.example';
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
    await addCustomer('Harbor Clinic', 'omar@harborclinic.example');
    owner = await signInOwner();
    await owner.post(`/customers/${fern}/people`, { person: 'Jonas Weber', email: JONAS });
    path = `/projects/${await addProject('Online shop relaunch', fern)}`;
    lina = await signInPerson(LINA);
  });

  it('go to every person at the customer, one email each, and to nobody else', async () => {
    const response = await publish();
    expect(response.headers.get('Location')).toBe(`${path}?notice=update-published`);
    expect(mail.emails.map(({ to }) => to).sort()).toEqual([JONAS, LINA]);
    const [email] = mail.emails;
    expect(email?.subject).toBe('Online shop relaunch: Checkout works');
    expect(email?.text).toContain(`${ORIGIN}${path}/updates/${await firstUpdate()}\n`);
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

  it('do not stop a comment when they cannot be sent', async () => {
    await publish();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    expect((await comment(lina, 'Hello')).status).toBe(303);
    expect(await count('comments')).toBe(1);
  });
});
