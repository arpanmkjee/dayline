import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hourIn } from '../src/projects/days';
import { sendReminders } from '../src/projects/reminders';
import { setFinished } from '../src/projects/repository';
import { createUpdate } from '../src/updates/repository';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  ORIGIN,
  signInMember,
  signInOwner,
} from './helpers';

const at = (day: string, hour = '09') => new Date(`${day}T${hour}:17:00Z`);

describe('reminders to write an update', () => {
  let mail: ReturnType<typeof catchEmails>;
  let shop: string;

  /** The projects in the emails since the last call. */
  const remind = async (day: string, hour?: string) => {
    mail.emails.length = 0;
    await sendReminders(env, at(day, hour));
    return mail.emails.map(({ to, text }) => ({ to, text }));
  };
  const post = (project: string, day: string | null) =>
    createUpdate(env.DB, project, { title: 'Update', body: 'Text' }, day, 'Maya Rao');

  beforeEach(async () => {
    mail = catchEmails();
    // It starts on January 6 and reminds after 3 days.
    shop = await addProject('Online shop', await addCustomer('Fern & Fold', 'lina@fernfold.test'));
  });

  it('come after the chosen days without an update, and then not every day', async () => {
    expect(await remind('2027-01-08')).toEqual([]);
    expect(await remind('2027-01-09')).toHaveLength(1);
    expect(await remind('2027-01-09', '10')).toEqual([]);
    expect(await remind('2027-01-11')).toEqual([]);
    expect(await remind('2027-01-12')).toHaveLength(1);
    await post(shop, '2027-01-12');
    expect(await remind('2027-01-14')).toEqual([]);
    const [email] = await remind('2027-01-15');
    expect(email?.to).toBe(env.OWNER_EMAIL);
    expect(email?.text).toContain('Online shop: no update for 3 days');
  });

  it('count a draft as no update', async () => {
    await post(shop, null);
    expect((await remind('2027-01-09'))[0]?.text).toContain('Online shop: no update yet');
  });

  it('come in the morning of the agency', async () => {
    expect(await remind('2027-01-09', '08')).toEqual([]);
    expect(hourIn('Asia/Kolkata', at('2027-01-09', '03'))).toBe(8);
    expect(hourIn('UTC', at('2027-01-09', '00'))).toBe(0);
  });

  it('name all quiet projects in one email, with a link when the address is known', async () => {
    await addProject('Booking', await addCustomer('Harbor', 'omar@harborclinic.test'));
    const browser = new Browser();
    await signInOwner();
    await browser.post('/sign-in', { email: env.OWNER_EMAIL });
    await browser.post('/sign-in/code', { code: mail.lastCode() });
    const emails = await remind('2027-01-09');
    expect(emails).toHaveLength(1);
    expect(emails[0]?.text).toContain('Booking: no update yet');
    expect(emails[0]?.text).toContain(`${ORIGIN}/projects/${shop}/updates/new`);
  });

  it('go to each team member for their own projects', async () => {
    const booking = await addProject('Booking', await addCustomer('Harbor', 'omar@harbor.test'));
    await signInMember('sam@northlight.test', booking);
    const emails = await remind('2027-01-09');
    expect(emails.map(({ to }) => to)).toEqual([env.OWNER_EMAIL, 'sam@northlight.test']);
    expect(emails[1]?.text).toContain('Booking');
    expect(emails[1]?.text).not.toContain('Online shop');
  });

  it('never come for projects that need none', async () => {
    await addProject('No customer');
    await env.DB.prepare('UPDATE projects SET remind_after = 0 WHERE id = ?').bind(shop).run();
    expect(await remind('2027-01-20')).toEqual([]);
    await env.DB.prepare('UPDATE projects SET remind_after = 3 WHERE id = ?').bind(shop).run();
    await setFinished(env.DB, shop, '2027-01-19');
    expect(await remind('2027-01-20')).toEqual([]);
    await setFinished(env.DB, shop, null);
    expect(await remind('2027-01-20')).toHaveLength(1);
  });

  it('are tried again when the email was not sent', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('{}', { status: 500 }));
    await expect(sendReminders(env, at('2027-01-09'))).rejects.toThrow();
    expect(await remind('2027-01-09', '10')).toHaveLength(1);
  });
});
