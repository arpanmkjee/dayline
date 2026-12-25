import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteUnusedImages } from '../src/images/repository';
import { titleOf } from '../src/problems/views';
import { sendSummaries } from '../src/summary/weekly';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  count,
  ORIGIN,
  reportProblem,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';
const JONAS = 'jonas@fernfold.test';
const SAM = 'sam@northlight.test';
const NOW = Date.parse('2027-01-19T12:00:00Z');
const MINUTE = 60_000;

describe('problems', () => {
  let mail: ReturnType<typeof catchEmails>;
  let fern: string;
  let project: string;
  let path: string;
  let owner: Browser;
  let lina: Browser;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    mail = catchEmails();
    fern = await addCustomer('Fern & Fold', LINA);
    project = await addProject('Online shop', fern);
    path = `/projects/${project}`;
    owner = await signInOwner();
    lina = await signInPerson(LINA);
    await owner.post(`/customers/${fern}/people`, { person: 'Jonas Weber', email: JONAS });
    await edit({ showProblems: 'on', customer: fern });
    mail.emails.length = 0;
  });

  const edit = (fields: Record<string, string>) =>
    owner.post(`${path}/edit`, {
      name: 'Online shop',
      summary: 'A shop',
      start: '2027-01-06',
      days: '21',
      remind: '3',
      ...fields,
    });
  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  const report = (browser = lina, problem = 'The cart is empty') =>
    browser.post(`${path}/problems`, { problem });
  const problemId = async () =>
    (await env.DB.prepare('SELECT id FROM problems ORDER BY rowid DESC').first<string>(
      'id',
    )) as string;
  const act = async (browser: Browser, action: string, fields: Record<string, string> = {}) =>
    browser.post(`${path}/problems/${await problemId()}/${action}`, fields);
  const stateNow = () => env.DB.prepare('SELECT state FROM problems').first<string>('state');
  const recipients = () => mail.emails.map(({ to }) => to).sort();
  const wait = (minutes: number) => vi.setSystemTime(Date.now() + minutes * MINUTE);

  it('are off until the agency turns them on, and hidden but kept after that', async () => {
    await report();
    await edit({ customer: fern });
    expect(await html(lina)).not.toContain('The cart is empty');
    expect(await html(lina)).not.toContain('Report a problem');
    expect((await report()).status).toBe(404);
    expect((await act(owner, 'state', { state: 'fixed' })).status).toBe(404);
    await edit({ customer: fern, showProblems: 'on' });
    expect(await html(lina)).toContain('The cart is empty');
  });

  it('are reported by the customer, and the agency gets an email without the text', async () => {
    await signInMember(SAM, project);
    expect(await html(lina)).toContain('No problems reported.');
    const answer = await report();
    const link = `${path}/problems/${await problemId()}`;
    expect(answer.headers.get('Location')).toBe(
      `${path}?notice=problem-reported#problem-${await problemId()}`,
    );
    expect(recipients()).toEqual([env.OWNER_EMAIL, SAM].sort());
    expect(mail.emails[0]?.text).toContain(`${ORIGIN}${link}`);
    expect(mail.emails[0]?.text).not.toContain('cart');
    for (const browser of [lina, owner]) {
      const page = await html(browser);
      expect(page).toContain('1 open');
      expect(page).toContain('The cart is empty');
      expect(page).toContain('Received');
    }
    expect(await html(lina)).not.toContain('/state"');
    expect(await html(owner)).not.toContain('/reopen"');
    expect(await html(owner, '/projects')).toContain('Open problems: 1');
  });

  it('need a few words, also with a picture', async () => {
    const upload = await lina.upload(`${path}/images`, 'cart.gif', 'GIF89a');
    const { id } = await upload.json<{ id: string }>();
    const refused = await lina.post(`${path}/problems`, { problem: '', image: id });
    expect(refused.status).toBe(422);
    const page = await refused.text();
    expect(page).toContain('Enter a few words about the problem.');
    expect(page).toContain(`value="${id}"`);
    expect((await report(lina, 'x'.repeat(2001))).status).toBe(422);
    expect(await count('problems')).toBe(0);
  });

  it('keep their pictures away from visitors and from the cleaning', async () => {
    const upload = await lina.upload(`${path}/images`, 'cart.gif', 'GIF89a');
    const { id } = await upload.json<{ id: string }>();
    await lina.post(`${path}/problems`, { problem: 'See the picture', image: id });
    wait(3 * 24 * 60);
    await deleteUnusedImages(env.DB);
    const jonas = await signInPerson(JONAS);
    for (const browser of [jonas, owner]) {
      expect((await browser.get(`${path}/images/${id}`)).status).toBe(200);
    }
    const token = await env.DB.prepare('SELECT share_token FROM projects').first('share_token');
    expect((await new Browser().get(`/p/${token}/images/${id}`)).status).toBe(404);
    await owner.post(`${path}/delete`, { confirm: 'Online shop' });
    expect(await count('problem_messages')).toBe(0);
    expect(await env.FILES.get(id)).toBeNull();
  });

  it('are not on the public link, which leads through the sign-in to the form', async () => {
    await report();
    const token = await env.DB.prepare('SELECT share_token FROM projects').first('share_token');
    const visitor = new Browser();
    const page = await html(visitor, `/p/${token}`);
    expect(page).not.toContain('The cart is empty');
    expect(page).not.toContain('1 open');
    expect(page).toContain(`href="${path}/problems"`);
    expect((await visitor.get(`${path}/problems`)).headers.get('Location')).toBe('/sign-in');
    await visitor.post('/sign-in', { email: LINA });
    const signedIn = await visitor.post('/sign-in/code', { code: mail.lastCode() });
    expect(signedIn.headers.get('Location')).toBe(`${path}/problems`);
    expect((await visitor.get(`${path}/problems`)).headers.get('Location')).toBe(
      `${path}#report-problem`,
    );
  });

  it('give an email to the person who reported when they are fixed', async () => {
    await report();
    mail.emails.length = 0;
    await act(owner, 'state', { state: 'in_progress' });
    expect(mail.emails).toEqual([]);
    expect(await html(lina)).toContain('In progress');
    const done = await act(owner, 'state', { state: 'fixed' });
    expect(done.headers.get('Location')).toContain('notice=problem-fixed#');
    expect(recipients()).toEqual([LINA]);
    expect(mail.emails[0]?.text).toContain('(Tue, Jan 19) is fixed.');
    expect(mail.emails[0]?.text).toContain('Still a problem');
    expect(mail.emails[0]?.text).not.toContain('cart');
    expect(await html(lina)).toContain('None open, 1 fixed');
    // A second click changes nothing and sends nothing.
    await act(owner, 'state', { state: 'fixed' });
    expect(mail.emails).toHaveLength(1);
  });

  it('tell everybody at the customer when the agency reported them', async () => {
    const answer = await report(owner);
    expect(answer.headers.get('Location')).toContain('notice=problem-added');
    expect(mail.emails).toEqual([]);
    await act(owner, 'state', { state: 'fixed' });
    expect(recipients()).toEqual([JONAS, LINA]);
  });

  it('say so when nobody wants the email, or when it fails', async () => {
    await report();
    await lina.post('/settings', { language: 'en' });
    const quiet = await act(owner, 'state', { state: 'fixed' });
    expect(quiet.headers.get('Location')).toContain('problem-fixed-quiet');
    await lina.post('/settings', { language: 'en', answers: 'on' });
    await act(owner, 'state', { state: 'received' });
    vi.mocked(fetch).mockRejectedValue(new Error('No connection.'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failed = await act(owner, 'state', { state: 'fixed' });
    expect(failed.headers.get('Location')).toContain('problem-fixed-no-email');
    expect(await stateNow()).toBe('fixed');
  });

  it('open again with one click, only when they are fixed and only for a customer', async () => {
    await report();
    await act(owner, 'state', { state: 'in_progress' });
    await act(lina, 'reopen');
    expect(await stateNow()).toBe('in_progress');
    await act(owner, 'state', { state: 'fixed' });
    expect((await act(owner, 'reopen')).status).toBe(404);
    mail.emails.length = 0;
    const answer = await act(lina, 'reopen');
    expect(answer.headers.get('Location')).toContain('notice=problem-reopened');
    expect(await stateNow()).toBe('received');
    expect(recipients()).toEqual([env.OWNER_EMAIL]);
    // Fixed a second time, with an email that Resend does not take for the first one.
    wait(1);
    await act(owner, 'state', { state: 'fixed' });
    const keys = mail.keys.filter((key) => key?.startsWith('problem-fixed-'));
    expect(new Set(keys).size).toBe(2);
  });

  it('need an answer when they are not in the scope', async () => {
    await report(lina, 'Vouchers are missing');
    const refused = await act(owner, 'state', { state: 'out_of_scope', answer: '' });
    expect(refused.status).toBe(422);
    expect(await refused.text()).toContain('Enter a short answer.');
    expect(await stateNow()).toBe('received');
    mail.emails.length = 0;
    await act(owner, 'state', { state: 'out_of_scope', answer: 'I can send you a price.' });
    expect(recipients()).toEqual([LINA]);
    const page = await html(lina);
    expect(page).toContain('Not in the scope');
    expect(page).toContain('I can send you a price.');
    expect(page).toContain('None open');
    expect((await act(owner, 'state', { state: 'gone' })).status).toBe(404);
  });

  it('send one email for messages that follow each other', async () => {
    await report();
    await report(lina, 'And the search is slow');
    await act(lina, 'comments', { comment: 'On my phone' });
    expect(recipients()).toEqual([env.OWNER_EMAIL]);
    await act(owner, 'comments', { comment: 'Which phone?' });
    expect(recipients()).toEqual([LINA, env.OWNER_EMAIL].sort());
    wait(11);
    await act(lina, 'comments', { comment: 'An old one' });
    expect(mail.emails).toHaveLength(3);
  });

  it('never move to another company', async () => {
    const harbor = await addCustomer('Harbor', 'omar@harbor.test');
    await report();
    expect((await edit({ customer: harbor, showProblems: 'on' })).status).toBe(422);
    expect((await edit({ customer: fern, showProblems: 'on' })).status).toBe(303);
  });

  it('can be read but not changed in the archive', async () => {
    await report();
    await owner.post(`${path}/archived`, { status: 'archived' });
    const page = await html(lina);
    expect(page).toContain('The cart is empty');
    expect(page).not.toContain('Report a problem');
    expect((await report()).status).toBe(409);
  });

  it('are in the weekly summary', async () => {
    const browser = new Browser();
    await browser.post('/sign-in', { email: env.OWNER_EMAIL });
    await browser.post('/sign-in/code', { code: mail.lastCode() });
    await lina.post('/settings', { language: 'en', weekly: 'on' });
    wait(1);
    await reportProblem(project);
    await act(owner, 'comments', { comment: 'I look at it.' });
    await act(owner, 'state', { state: 'fixed' });
    mail.emails.length = 0;
    vi.setSystemTime(Date.parse('2027-01-25T09:17:00Z'));
    await sendSummaries(env);
    expect(mail.emails[0]?.text).toContain('1 new answer');
    expect(mail.emails[0]?.text).toContain('1 problem fixed');
  });

  it('take their title from the first line', () => {
    const problem = (body: string) =>
      ({ messages: [{ body }] }) as unknown as Parameters<typeof titleOf>[0];
    expect(titleOf(problem('\n**The cart** is empty\nOn my phone'))).toBe('The cart is empty');
    expect(titleOf(problem('😀'.repeat(200)))).toBe(`${'😀'.repeat(90)}…`);
  });
});
