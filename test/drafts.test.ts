import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readAnswer } from '../src/drafts/writer';
import type { Bindings } from '../src/env';
import { parseRepository } from '../src/projects/form';
import { sendReminders } from '../src/projects/reminders';
import { addCustomer, addProject, Browser, catchEmails, count, signInOwner } from './helpers';

const commit = (message: string, type = 'User') => ({ author: { type }, commit: { message } });
const WORK = [
  commit('Search finds product codes\n\nInternal: uses an index.'),
  commit('Merge pull request #12 from northlight/search'),
  commit('Bump hono from 4 to 5', 'Bot'),
  commit('Add gift cards'),
];

describe('drafts of updates', () => {
  let mail: ReturnType<typeof catchEmails>;
  let owner: Browser;
  let project: string;
  let path: string;
  let calls: { url: URL; token: string | null }[];
  let answer: () => Response;

  beforeEach(async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-19T12:00:00Z'), toFake: ['Date'] });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mail = catchEmails();
    calls = [];
    answer = () => Response.json(WORK);
    const emails = vi.mocked(fetch).getMockImplementation() as typeof fetch;
    vi.mocked(fetch).mockImplementation(async (address, init) => {
      const url = new URL(String(address));
      if (url.hostname !== 'api.github.com') return emails(address as string, init);
      calls.push({ url, token: new Headers(init?.headers).get('Authorization') });
      return answer();
    });
    project = await addProject(
      'Online shop',
      await addCustomer('Fern & Fold', 'lina@fernfold.test'),
    );
    path = `/projects/${project}/updates/draft`;
    owner = await signInOwner();
  });

  const connect = () => env.DB.prepare("UPDATE projects SET repository = 'northlight/shop'").run();
  /** Asks for a draft with these settings, and returns the page. */
  const draft = async (fields: Record<string, string>, settings: Partial<Bindings> = {}) => {
    const browser = new Browser(settings);
    for (const [name, value] of owner.cookies) browser.cookies.set(name, value);
    const response = await browser.post(path, fields);
    return { status: response.status, page: await response.text() };
  };
  const writer = (content: string) => {
    const run = vi.fn(async () => ({ choices: [{ message: { content } }] }));
    return { run, AI: { run } as unknown as Ai };
  };

  it('come from a note and the titles of new work, and are never saved', async () => {
    await connect();
    const { run, AI } = writer('Search is better\n\nYou can now search by product code.');
    const { page } = await draft({ note: 'search done', language: 'de' }, { AI });
    expect(page).toContain('value="Search is better"');
    expect(page).toContain('You can now search by product code.');
    const [, input] = run.mock.calls[0] as unknown as [string, { messages: { content: string }[] }];
    expect(input.messages[0]?.content).toContain('Write in German.');
    const source = input.messages[1]?.content ?? '';
    expect(source).toContain('search done');
    expect(source).toContain('- Add gift cards\n- Search finds product codes');
    for (const hidden of ['Merge', 'Bump', 'Internal']) expect(source).not.toContain(hidden);
    expect(await count('updates')).toBe(0);
    expect(mail.emails).toEqual([]);
  });

  it.each<[string, Partial<Bindings>]>([
    ['no model', {}],
    ['a refused model', { AI: { run: vi.fn().mockRejectedValue(new Error('4006')) } as never }],
    ['a wrong answer', writer('Only one line')],
  ])('are the own text of the agency with %s', async (_name, settings) => {
    await connect();
    const { page } = await draft({ note: 'Search is ready', language: 'en' }, settings);
    expect(page).toContain('value="Search is ready"');
    expect(page).toContain('- Add gift cards\n- Search finds product codes');
    expect(page).toContain('The writer is not available now');
  });

  it('ask GitHub only for the work since the last update, with the token if there is one', async () => {
    await connect();
    await draft({ note: '' });
    await draft({ note: '' }, { GITHUB_TOKEN: 'github_pat_test' });
    expect(calls.map(({ token }) => token)).toEqual([null, 'Bearer github_pat_test']);
    expect(calls[0]?.url.pathname).toBe('/repos/northlight/shop/commits');
    expect(calls[0]?.url.searchParams.get('since')).toBe('2027-01-19T12:00:00.000Z');
  });

  it('say when GitHub gives no access, and still use the note', async () => {
    await connect();
    answer = () => new Response('{}', { status: 404 });
    expect((await draft({ note: '' })).page).toContain('Dayline cannot read northlight/shop');
    expect((await draft({ note: 'Gift cards' })).page).toContain('value="Gift cards"');
  });

  it('say when there is nothing new', async () => {
    await connect();
    answer = () => Response.json([]);
    expect((await draft({ note: '' })).page).toContain('There is no new work');
  });

  it('need a note when there is no repository', async () => {
    expect((await draft({ note: '' })).status).toBe(422);
    expect(calls).toEqual([]);
  });

  it('are ready in the reminder, once, and stay hidden until the agency publishes them', async () => {
    await connect();
    await owner.post('/sign-in', { email: env.OWNER_EMAIL });
    await owner.post('/sign-in/code', { code: mail.lastCode() });
    const remind = (day: string) => sendReminders(env, new Date(`${day}T09:17:00Z`));
    await remind('2027-01-19');
    const id = await env.DB.prepare('SELECT id FROM updates WHERE published_at IS NULL').first(
      'id',
    );
    expect(mail.emails.at(-1)?.text).toContain(`/updates/${id}/edit`);
    await remind('2027-01-22');
    expect(await count('updates')).toBe(1);
    expect(calls).toHaveLength(1);
  });

  it('do not stop the reminder when GitHub fails', async () => {
    await connect();
    answer = () => new Response('', { status: 500 });
    await sendReminders(env, new Date('2027-01-19T09:17:00Z'));
    expect(mail.emails).toHaveLength(1);
    expect(await count('updates')).toBe(0);
  });

  it.each([
    ['northlight/shop', 'northlight/shop'],
    ['https://github.com/northlight/shop.git', 'northlight/shop'],
    ['https://github.com/northlight/shop/pulls', null],
    ['../secret', null],
    ['northlight/..', null],
    ['https://gitlab.com/a/b', null],
  ])('take only a repository on GitHub: %s', (text, repository) => {
    expect(parseRepository(text)).toBe(repository);
  });

  it('read the answer of a model', () => {
    expect(readAnswer('**Search is ready**\n\nIt works.')).toEqual({
      title: 'Search is ready',
      body: 'It works.',
    });
    expect(readAnswer('')).toBe(null);
  });
});
