import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sendSummaries } from '../src/summary/weekly';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  ORIGIN,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';
const MONDAY = Date.parse('2027-01-18T09:17:00Z');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe('the weekly summary', () => {
  let mail: ReturnType<typeof catchEmails>;
  let path: string;
  let owner: Browser;
  let lina: Browser;

  beforeEach(async () => {
    vi.useFakeTimers({ now: MONDAY - 4 * DAY, toFake: ['Date'] });
    mail = catchEmails();
    path = `/projects/${await addProject('Online shop', await addCustomer('Fern & Fold', LINA))}`;
    owner = await signInOwner();
    const browser = new Browser();
    await browser.post('/sign-in', { email: env.OWNER_EMAIL });
    await browser.post('/sign-in/code', { code: mail.lastCode() });
    lina = await signInPerson(LINA);
    await lina.post('/settings', { language: 'en', weekly: 'on', needs: 'on' });
    vi.setSystemTime(MONDAY - 3 * DAY);
    mail.emails.length = 0;
  });

  const publish = (title: string) =>
    owner.post(`${path}/updates`, { title, body: 'Secret text', action: 'publish' });
  /** The emails of a run at this time. */
  const run = async (time: number) => {
    vi.setSystemTime(time);
    mail.emails.length = 0;
    await sendSummaries(env);
    return mail.emails;
  };

  it('replaces the emails about updates and answers', async () => {
    expect((await publish('Search')).headers.get('Location')).toContain('update-published-quiet');
    const id = await env.DB.prepare('SELECT id FROM updates').first('id');
    await owner.post(`${path}/updates/${id}/comments`, { comment: 'Any question?' });
    expect(mail.emails).toEqual([]);
    const [email, ...others] = await run(MONDAY);
    expect(others).toEqual([]);
    expect(email?.to).toBe(LINA);
    for (const part of [
      'Online shop: Day 13 of 21',
      '- Search',
      '1 new',
      `${ORIGIN}/p/`,
      '/emails/',
    ])
      expect(email?.text).toContain(part);
    expect(email?.text).not.toContain('Secret text');
  });

  it('does not wait with what the agency needs', async () => {
    await owner.post(`${path}/requests`, { title: 'Final logo', date: '' });
    await owner.post(`${path}/approvals`, { title: 'New price', details: '' });
    expect(mail.emails.map(({ to }) => to)).toEqual([LINA, LINA]);
    const [email] = await run(MONDAY);
    expect(email?.text).toContain('- New price');
    expect(email?.text).toContain('- Final logo');
  });

  it('comes once, on Monday morning, with the news since the last one', async () => {
    await publish('Search');
    expect(await run(MONDAY - DAY)).toEqual([]);
    expect(await run(MONDAY - HOUR)).toEqual([]);
    expect(await run(MONDAY)).toHaveLength(1);
    expect(await run(MONDAY + HOUR)).toEqual([]);
    expect(await run(MONDAY + DAY)).toEqual([]);
    const [next] = await run(MONDAY + 7 * DAY);
    expect(next?.text).not.toContain('Search');
    expect(next?.text).toContain('Online shop');
  });

  it('is tried again in the next hour when it fails', async () => {
    const works = vi.mocked(fetch).getMockImplementation();
    vi.mocked(fetch).mockRejectedValue(new Error('No connection.'));
    await expect(run(MONDAY)).rejects.toThrow('No connection.');
    vi.mocked(fetch).mockImplementation(works as typeof fetch);
    expect(await run(MONDAY + HOUR)).toHaveLength(1);
  });

  it('goes to nobody who did not choose it, or who has no open project', async () => {
    await addCustomer('Harbor', 'omar@harbor.test');
    await owner.post(`${path}/finished`, { status: 'finished' });
    await env.DB.prepare("UPDATE projects SET finished_on = '2027-01-16'").run();
    expect(await run(MONDAY)).toEqual([]);
  });

  it('is in the language of the person', async () => {
    await lina.post('/settings', { language: 'de', weekly: 'on' });
    const [email] = await run(MONDAY);
    expect(email?.subject).toBe('Ihre Woche mit Northlight Studio');
    expect(email?.text).toContain('Tag 13 von 21');
  });
});
