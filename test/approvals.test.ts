import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  count,
  ORIGIN,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';
const SAM = 'sam@northlight.test';

describe('approvals', () => {
  let mail: ReturnType<typeof catchEmails>;
  let fern: string;
  let project: string;
  let path: string;
  let owner: Browser;
  let lina: Browser;

  beforeEach(async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-19T12:00:05Z'), toFake: ['Date'] });
    mail = catchEmails();
    fern = await addCustomer('Fern & Fold', LINA);
    project = await addProject('Online shop', fern);
    path = `/projects/${project}`;
    owner = await signInOwner();
    lina = await signInPerson(LINA);
  });

  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  const ask = (title = 'Gift cards for 400 euros', details = 'See https://demo.example/v2') =>
    owner.post(`${path}/approvals`, { title, details });
  const approvalId = async () =>
    (await env.DB.prepare('SELECT id FROM approvals ORDER BY rowid DESC').first<string>(
      'id',
    )) as string;
  const approve = async (browser: Browser) =>
    browser.post(`${path}/approvals/${await approvalId()}/approve`);

  it('ask each person at the customer by email, and keep the details behind the sign-in', async () => {
    expect((await ask()).headers.get('Location')).toBe(`${path}?notice=approval-added`);
    expect(mail.emails.map(({ to }) => to)).toEqual([LINA]);
    const text = mail.emails[0]?.text ?? '';
    expect(text).toContain('Gift cards for 400 euros');
    expect(text).toContain(`${ORIGIN}${path}/approvals/${await approvalId()}`);
    expect(text).not.toContain('demo.example');
    const page = await html(lina);
    expect(page).toContain('href="https://demo.example/v2"');
    expect(page).toContain(`${path}/approvals/${await approvalId()}/approve`);
    expect(await html(owner)).not.toContain('/approve"');
  });

  it('lead from the email through the sign-in to the button, and approve nothing on the way', async () => {
    await ask();
    const link = `${path}/approvals/${await approvalId()}`;
    const phone = new Browser();
    expect((await phone.get(link)).headers.get('Location')).toBe('/sign-in');
    await phone.post('/sign-in', { email: LINA });
    const signedIn = await phone.post('/sign-in/code', { code: mail.lastCode() });
    expect(signedIn.headers.get('Location')).toBe(link);
    expect((await phone.get(link)).headers.get('Location')).toBe(`${path}#approvals`);
    expect(await count('approval_records')).toBe(0);
  });

  it('need a sign-in, also with a public link', async () => {
    await ask();
    await owner.post(`${path}/link`, { status: 'on' });
    const token = await env.DB.prepare('SELECT share_token FROM projects').first('share_token');
    const visitor = new Browser();
    const page = await html(visitor, `/p/${token}`);
    expect(page).toContain('Gift cards for 400 euros');
    expect(page).not.toContain('/approve"');
    const id = await approvalId();
    expect((await visitor.post(`/p/${token}/approvals/${id}/approve`)).status).not.toBe(200);
    expect((await approve(visitor)).headers.get('Location')).toBe('/sign-in');
    expect(await count('approval_records')).toBe(0);
  });

  it('can never be given by the agency', async () => {
    await ask();
    const member = await signInMember(SAM, project);
    for (const browser of [owner, member]) expect((await approve(browser)).status).toBe(404);
    expect(await count('approval_records')).toBe(0);
  });

  it('keep the name and the date, and give a full copy to both sides', async () => {
    await signInMember(SAM, project);
    await ask();
    mail.emails.length = 0;
    expect((await approve(lina)).headers.get('Location')).toBe(`${path}?notice=approved#approvals`);
    expect(mail.emails.map(({ to }) => to).sort()).toEqual([LINA, env.OWNER_EMAIL, SAM].sort());
    for (const { text } of mail.emails) {
      for (const part of [
        'Contact at Fern & Fold',
        LINA,
        'Fern & Fold',
        'Online shop',
        'Jan 19, 2027',
        '12:00:05',
        'UTC',
        'Gift cards for 400 euros',
        'https://demo.example/v2',
        await approvalId(),
      ])
        expect(text).toContain(part);
    }
    for (const browser of [lina, owner]) {
      const page = await html(browser);
      expect(page).toContain('Contact at Fern &amp; Fold, Fern &amp; Fold');
      expect(page).toContain('Tue, Jan 19');
      expect(page).not.toContain('/approve"');
    }
  });

  it('keep the first name when two people click', async () => {
    await owner.post(`/customers/${fern}/people`, { person: 'Jonas', email: 'jonas@fern.test' });
    const jonas = await signInPerson('jonas@fern.test');
    await ask();
    await Promise.all([approve(lina), approve(jonas)]);
    expect(await count('approval_records')).toBe(1);
    const before = await env.DB.prepare('SELECT * FROM approval_records').first();
    mail.emails.length = 0;
    await approve(jonas);
    expect(await env.DB.prepare('SELECT * FROM approval_records').first()).toEqual(before);
    expect(mail.emails).toEqual([]);
  });

  it('can be removed only while they are open', async () => {
    await ask('First');
    const remove = async () => owner.post(`${path}/approvals/${await approvalId()}/remove`);
    expect((await remove()).status).toBe(303);
    await ask('Second');
    await approve(lina);
    expect((await remove()).status).toBe(404);
    expect(await count('approvals')).toBe(1);
  });

  it('never change, not even in the database', async () => {
    await ask();
    const run = (sql: string) => env.DB.prepare(sql).run();
    await expect(run("UPDATE approvals SET title = 'Other'")).rejects.toThrow('never changes');
    await approve(lina);
    for (const sql of [
      "UPDATE approvals SET approved_by = 'Other'",
      'UPDATE approvals SET approved_on = NULL, approved_by = NULL',
      "UPDATE approval_records SET title = 'Other'",
      'UPDATE approval_records SET approved_at = 0',
    ])
      await expect(run(sql), sql).rejects.toThrow('never changes');
  });

  it('keep the proof for the owner after the project and the customer are deleted', async () => {
    await ask();
    await approve(lina);
    await owner.post(`${path}/delete`, { confirm: 'Online shop' });
    await owner.post(`/customers/${fern}/delete`, { confirm: 'Fern & Fold' });
    expect([await count('projects'), await count('customers'), await count('users')]).toEqual([
      0, 0, 1,
    ]);
    const page = await html(owner, '/approvals');
    for (const part of ['Gift cards for 400 euros', LINA, 'Fern &amp; Fold', 'Online shop'])
      expect(page).toContain(part);
    expect(await html(owner, '/projects')).toContain('href="/approvals"');
  });

  it('need a title, and keep what was typed', async () => {
    const response = await owner.post(`${path}/approvals`, { title: ' ', details: 'Two pages' });
    expect(response.status).toBe(422);
    expect(await response.text()).toContain('Two pages');
    expect(await count('approvals')).toBe(0);
  });

  it('stay when an email fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No connection.'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await ask()).headers.get('Location')).toBe(`${path}?notice=approval-added-no-email`);
    expect((await approve(lina)).status).toBe(303);
    expect(await count('approval_records')).toBe(1);
  });
});
