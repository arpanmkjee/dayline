import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { syncProblems } from '../src/problems/linear';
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
const KEY = { LINEAR_API_KEY: 'lin_api_test' };

interface Issue {
  id: string;
  url: string;
  state: { type: string };
  completedAt: string | null;
}

describe('problems in Linear', () => {
  let mail: ReturnType<typeof catchEmails>;
  let project: string;
  let path: string;
  let owner: Browser;
  let lina: Browser;
  let issues: Issue[];
  let created: Record<string, string>[];
  let isDown: boolean;

  /** A small copy of Linear with one team. */
  function answer(query: string, variables: Record<string, unknown>) {
    const find = (id: unknown) => issues.find((issue) => issue.id === id);
    const nodes = issues.filter(({ id }) => (variables.ids as string[])?.includes(id));
    if (query.includes('ProblemTarget')) {
      return {
        project: { id: 'project-uuid', teams: { nodes: [{ id: 'team' }] } },
        issues: { nodes },
      };
    }
    if (query.includes('ProblemStates')) return { issues: { nodes } };
    if (query.includes('ProblemCreate')) {
      const input = variables.input as Record<string, string>;
      if (find(input.id)) throw new Error('This id exists.');
      created.push(input);
      const issue = {
        id: input.id as string,
        url: `https://linear.app/northlight/issue/NOR-${issues.length + 1}`,
        state: { type: 'backlog' },
        completedAt: null,
      };
      issues.push(issue);
      return { issueCreate: { issue: { ...issue } } };
    }
    if (query.includes('ProblemFirstState')) {
      const states = [
        { id: 'later', position: 2 },
        { id: 'todo', position: 1 },
      ];
      return { issue: { team: { states: { nodes: states } } } };
    }
    if (query.includes('ProblemReopen') && variables.state === 'todo') {
      const issue = find(variables.id) as Issue;
      Object.assign(issue, { state: { type: 'unstarted' }, completedAt: null });
      return { issueUpdate: { issue: { ...issue } } };
    }
    throw new Error(`Wrong query ${query}`);
  }

  beforeEach(async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-19T12:00:00Z'), toFake: ['Date'] });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mail = catchEmails();
    issues = [];
    created = [];
    isDown = false;
    const emails = vi.mocked(fetch).getMockImplementation() as typeof fetch;
    vi.mocked(fetch).mockImplementation(async (address, init) => {
      if (String(address) !== 'https://api.linear.app/graphql')
        return emails(address as string, init);
      if (isDown) return Response.json({ errors: [{ message: 'Down' }] }, { status: 500 });
      const { query, variables } = JSON.parse(String(init?.body));
      return Response.json({ data: answer(query, variables) });
    });
    project = await addProject('Portal', await addCustomer('Fern & Fold', LINA));
    path = `/projects/${project}`;
    await env.DB.prepare('UPDATE projects SET show_problems = 1, linear_project = ?')
      .bind('https://linear.app/northlight/project/portal-1a2b3c4d5e6f')
      .run();
    await env.DB.prepare("INSERT INTO settings (name, value) VALUES ('origin', ?)")
      .bind(ORIGIN)
      .run();
    const withKey = async (signedIn: Browser) => {
      const browser = new Browser(KEY);
      for (const [name, value] of signedIn.cookies) browser.cookies.set(name, value);
      return browser;
    };
    owner = await withKey(await signInOwner());
    lina = await withKey(await signInPerson(LINA));
  });

  const report = (problem = 'The cart is empty\nOn my phone') =>
    lina.post(`${path}/problems`, { problem });
  const sync = () => syncProblems({ ...env, ...KEY });
  const html = async (browser: Browser) => (await browser.get(path)).text();
  const problem = () =>
    env.DB.prepare('SELECT id, state FROM problems').first<{ id: string; state: string }>();
  /** Somebody moves the only issue in Linear. */
  const move = (type: string, completedAt: string | null = null) =>
    Object.assign(issues[0] as Issue, { state: { type }, completedAt });

  it('become an issue at once, with a link that only the agency sees', async () => {
    await report();
    const id = (await problem())?.id;
    expect(created).toEqual([
      {
        id,
        projectId: 'project-uuid',
        teamId: 'team',
        title: 'The cart is empty',
        description: `The cart is empty\nOn my phone\n\nReported by Contact at Fern & Fold in Dayline: ${ORIGIN}${path}/problems/${id}`,
      },
    ]);
    expect(await html(owner)).toContain('https://linear.app/northlight/issue/NOR-1');
    expect(await html(lina)).not.toMatch(/linear(?!Gradient)/i);
  });

  it('are sent later when Linear does not answer, and never twice', async () => {
    isDown = true;
    expect((await report()).status).toBe(303);
    expect(await html(owner)).toContain('Not in Linear yet.');
    expect(await html(lina)).not.toMatch(/linear(?!Gradient)/i);
    isDown = false;
    await sync();
    await sync();
    expect(created).toHaveLength(1);
    // The issue exists, but its answer got lost.
    await env.DB.prepare('UPDATE problems SET issue_url = NULL').run();
    await sync();
    expect(created).toHaveLength(1);
    expect(await html(owner)).toContain('NOR-1');
  });

  it('get their state from the issue, and the customer gets the email', async () => {
    await report();
    mail.emails.length = 0;
    move('started');
    await sync();
    expect((await problem())?.state).toBe('in_progress');
    expect(mail.emails).toEqual([]);
    move('completed', '2027-01-19T13:00:00Z');
    await sync();
    await sync();
    expect((await problem())?.state).toBe('fixed');
    expect(mail.emails.map(({ to }) => to)).toEqual([LINA]);
  });

  it('keep what the agency chose in Dayline until the issue changes', async () => {
    await report();
    const id = (await problem())?.id;
    await owner.post(`${path}/problems/${id}/state`, { state: 'in_progress' });
    await sync();
    expect((await problem())?.state).toBe('in_progress');
    move('canceled');
    await sync();
    expect((await problem())?.state).toBe('in_progress');
    await owner.post(`${path}/problems/${id}/state`, { state: 'out_of_scope', answer: 'Later.' });
    move('completed', '2027-01-19T13:00:00Z');
    await sync();
    expect((await problem())?.state).toBe('out_of_scope');
  });

  it('open the issue again with "Still a problem", and can be fixed a second time', async () => {
    await report();
    move('completed', '2027-01-19T13:00:00Z');
    await sync();
    await lina.post(`${path}/problems/${(await problem())?.id}/reopen`);
    expect(issues[0]?.state.type).toBe('unstarted');
    await sync();
    expect((await problem())?.state).toBe('received');
    move('completed', '2027-01-19T14:00:00Z');
    await sync();
    expect((await problem())?.state).toBe('fixed');
  });

  it('see a second fix also when Linear did not open the issue again', async () => {
    await report();
    move('completed', '2027-01-19T13:00:00Z');
    await sync();
    isDown = true;
    await lina.post(`${path}/problems/${(await problem())?.id}/reopen`);
    isDown = false;
    await sync();
    expect((await problem())?.state).toBe('received');
    move('completed', '2027-01-19T14:00:00Z');
    await sync();
    expect((await problem())?.state).toBe('fixed');
  });

  it('stay in Dayline without a Linear project or a key', async () => {
    await env.DB.prepare('UPDATE projects SET linear_project = NULL').run();
    await report();
    await sync();
    expect(issues).toEqual([]);
    expect(await html(owner)).not.toContain('Not in Linear yet.');
  });
});
