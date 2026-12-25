import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseLinearProject } from '../src/linear/client';
import { syncLinear } from '../src/linear/sync';
import { readPlan } from '../src/plan/repository';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  count,
  signInOwner,
  signInPerson,
} from './helpers';

const ADDRESS = 'https://linear.app/northlight/project/portal-1a2b3c4d5e6f';
const KEY = { LINEAR_API_KEY: 'lin_api_test' };

interface Milestone {
  id: string;
  name: string;
  sortOrder: number;
  targetDate: string | null;
}

describe('the Linear connection', () => {
  let owner: Browser;
  let lina: Browser;
  let project: string;
  let path: string;
  let milestones: Milestone[];
  /** The type of each issue, by milestone. */
  let issues: Record<string, string[]>;
  let requests: { query: string; variables: Record<string, string>; key: string | null }[];
  let isDown: boolean;
  let pageSize: number;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-19T12:00:00Z') });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    catchEmails();
    milestones = [
      { id: 'm2', name: 'Build', sortOrder: 2, targetDate: '2027-02-10' },
      { id: 'm1', name: 'Design', sortOrder: 1, targetDate: null },
    ];
    issues = { m1: ['completed'], m2: ['completed', 'started', 'backlog', 'canceled', 'triage'] };
    requests = [];
    isDown = false;
    pageSize = 250;
    const emails = vi.mocked(fetch).getMockImplementation() as typeof fetch;
    vi.mocked(fetch).mockImplementation(async (address, init) => {
      if (String(address) !== 'https://api.linear.app/graphql')
        return emails(address as string, init);
      const body = JSON.parse(String(init?.body));
      requests.push({ ...body, key: new Headers(init?.headers).get('Authorization') });
      if (isDown) return Response.json({ errors: [{ message: 'Entity not found' }] });
      if (body.query.includes('Finished')) {
        const nodes = [
          { title: 'Fix race condition in auth', completedAt: '2027-01-18T10:00:00Z' },
          { title: 'Add the visits list', completedAt: '2027-01-17T10:00:00Z' },
        ];
        return Response.json({ data: { project: { issues: { nodes } } } });
      }
      const all = Object.entries(issues).flatMap(([id, types]) =>
        types.map((type) => ({ projectMilestone: { id }, state: { type } })),
      );
      const start = Number(body.variables.after ?? 0);
      const end = start + pageSize;
      return Response.json({
        data: {
          project: {
            projectMilestones: { nodes: milestones },
            issues: {
              nodes: all.slice(start, end),
              pageInfo: { hasNextPage: end < all.length, endCursor: String(end) },
            },
          },
        },
      });
    });
    project = await addProject('Portal', await addCustomer('Fern & Fold', 'lina@fernfold.test'));
    path = `/projects/${project}`;
    const signedIn = await signInOwner();
    owner = new Browser(KEY);
    for (const [name, value] of signedIn.cookies) owner.cookies.set(name, value);
    lina = await signInPerson('lina@fernfold.test');
  });

  const save = async (linear: string) => {
    const customer = await env.DB.prepare('SELECT id FROM customers').first<string>('id');
    return owner.post(`${path}/edit`, {
      name: 'Portal',
      summary: 'A portal.',
      start: '2027-01-06',
      days: '120',
      remind: '3',
      customer: customer ?? '',
      linear,
    });
  };
  const sync = () => syncLinear({ ...env, ...KEY });
  const phases = async () => (await readPlan(env.DB, project)).phases;
  const titles = async () => (await phases()).map(({ title }) => title);
  const html = async (browser: Browser) => (await browser.get(path)).text();

  it('fills the phases when the owner saves the address, and shows only counts', async () => {
    const response = await save(`${ADDRESS}/overview`);
    expect(response.headers.get('Location')).toBe(`${path}?notice=project-saved`);
    expect(await phases()).toMatchObject([
      { title: 'Design', endsOn: null, source: { done: 1, total: 1 } },
      { title: 'Build', endsOn: '2027-02-10', source: { done: 1, total: 3, isStarted: true } },
    ]);
    expect(requests).toMatchObject([{ key: 'lin_api_test', variables: { id: '1a2b3c4d5e6f' } }]);
    expect(requests[0]?.query).toContain('includeArchived: true');
    expect(requests[0]?.query).not.toMatch(/title|assignee|priority|comment|description/);
    const page = await html(lina);
    expect(page).toContain('Build');
    expect(page).toContain('1 of 3 parts ready');
    expect(page).not.toMatch(/linear(?!Gradient)/i);
  });

  it('follows Linear every hour, and keeps the order from there', async () => {
    await owner.post(`${path}/phases`, { title: 'Our own phase', date: '' });
    await save(ADDRESS);
    expect(await titles()).toEqual(['Our own phase', 'Design', 'Build']);
    await owner.post(`${path}/phases`, { title: 'Last', date: '' });
    issues.m2 = ['completed', 'completed'];
    milestones.push({ id: 'm3', name: 'Test', sortOrder: 1.5, targetDate: null });
    await sync();
    expect(await titles()).toEqual(['Our own phase', 'Design', 'Test', 'Build', 'Last']);
    expect((await phases())[3]?.source).toMatchObject({ done: 2, total: 2 });
  });

  it('uses a phase with the same name, and keeps its features', async () => {
    await owner.post(`${path}/phases`, { title: 'build', date: '2027-03-01' });
    const [phase] = await phases();
    await owner.post(`${path}/features`, { title: 'Checkout', phase: phase?.id as string });
    await save(ADDRESS);
    const plan = await readPlan(env.DB, project);
    expect(plan.phases).toHaveLength(2);
    // The date was chosen in Dayline, so it stays.
    expect(plan.phases[1]).toMatchObject({ id: phase?.id, title: 'Build', endsOn: '2027-03-01' });
    expect(plan.features[0]?.phaseId).toBe(phase?.id);
  });

  it('keeps a name that was changed in Dayline, and follows the others', async () => {
    await save(ADDRESS);
    const [design] = await phases();
    await owner.post(`${path}/phases/${design?.id}`, { title: 'How it looks', date: '' });
    milestones = milestones.map((milestone) => ({
      ...milestone,
      name: `${milestone.name} 2`,
      targetDate: '2027-02-20',
    }));
    await sync();
    expect(await phases()).toMatchObject([
      { title: 'How it looks', endsOn: '2027-02-20' },
      { title: 'Build 2', endsOn: '2027-02-20' },
    ]);
  });

  it('never shows a hidden phase to the customer, also after the next hour', async () => {
    await save(ADDRESS);
    const [, build] = await phases();
    await owner.post(`${path}/features`, { title: 'Secret work', phase: build?.id as string });
    expect(await html(lina)).toContain('Secret work');
    await owner.post(`${path}/phases/${build?.id}/hidden`, { hidden: 'yes' });
    await sync();
    const token = 'a'.repeat(32);
    await env.DB.prepare('UPDATE projects SET share_token = ?').bind(token).run();
    const shared = await (await new Browser().get(`/p/${token}`)).text();
    for (const page of [await html(lina), shared]) {
      expect(page).toContain('Design');
      expect(page).not.toMatch(/Secret work|>Build</);
    }
    expect(await html(owner)).toContain('Hidden from your customer');
    await owner.post(`${path}/phases/${build?.id}/hidden`, { hidden: 'no' });
    expect(await html(lina)).toContain('Secret work');
  });

  it('drops a milestone that is gone, but keeps its phase when it has features', async () => {
    await save(ADDRESS);
    const [, build] = await phases();
    await owner.post(`${path}/features`, { title: 'Checkout', phase: build?.id as string });
    milestones = [];
    await sync();
    expect(await phases()).toMatchObject([{ title: 'Build', source: null }]);
  });

  it('ends when the address is removed', async () => {
    await save(ADDRESS);
    await save('');
    expect(await phases()).toEqual([]);
    requests = [];
    await sync();
    expect(requests).toEqual([]);
  });

  it('counts the issues on every page of the answer', async () => {
    issues = { m1: Array(7).fill('completed') };
    pageSize = 3;
    await save(ADDRESS);
    expect((await phases())[0]?.source).toMatchObject({ done: 7, total: 7 });
    expect(requests.map(({ variables }) => variables.after)).toEqual([null, '3', '6']);
  });

  it('shows no wrong count when there are too many issues', async () => {
    issues = { m1: Array(20).fill('completed') };
    pageSize = 1;
    const response = await save(ADDRESS);
    expect(response.headers.get('Location')).toContain('project-saved-no-linear');
    expect(await phases()).toEqual([]);
  });

  it('keeps the last numbers when Linear is down, and tells only the agency', async () => {
    await save(ADDRESS);
    isDown = true;
    vi.setSystemTime(Date.parse('2027-01-19T21:00:00Z'));
    await sync();
    expect((await phases())[1]?.source).toMatchObject({ done: 1, total: 3 });
    expect(await html(owner)).toContain('Dayline could not read Linear for 9 hours.');
    expect(await html(lina)).not.toMatch(/linear(?!Gradient)/i);
  });

  it('says at once when the address or the key is wrong', async () => {
    isDown = true;
    expect((await save(ADDRESS)).headers.get('Location')).toContain('project-saved-no-linear');
    expect(await html(owner)).toContain('Dayline could not read Linear yet.');
    expect((await save('https://linear.app/northlight/issue/NOR-1')).status).toBe(422);
  });

  it('reads only projects that run', async () => {
    await save(ADDRESS);
    requests = [];
    await env.DB.prepare("UPDATE projects SET finished_on = '2027-01-19'").run();
    await sync();
    expect(requests).toEqual([]);
  });

  it('gives the finished issues to a draft, which stays with the agency', async () => {
    await save(ADDRESS);
    const response = await owner.post(`${path}/updates/draft`, { note: '', language: 'en' });
    const page = await response.text();
    expect(page).toContain('- Add the visits list\n- Fix race condition in auth');
    expect(requests.at(-1)?.variables.since).toBe('2027-01-19T12:00:00.000Z');
    expect(await count('updates')).toBe(0);
    isDown = true;
    const failed = await owner.post(`${path}/updates/draft`, { note: '', language: 'en' });
    expect(await failed.text()).toContain('Dayline cannot read the Linear project');
  });

  it.each([
    [`${ADDRESS}/overview?x=1`, ADDRESS],
    ['linear.app/northlight/project/1a2b3c4d5e6f', ADDRESS.replace('portal-', '')],
    ['https://linear.app.evil.test/a/project/b-1a2b3c4d5e6f', null],
    ['https://linear.app/northlight/project/portal', null],
    ['javascript:alert(1)', null],
  ])('takes only the address of a project: %s', (text, address) => {
    expect(parseLinearProject(text)).toBe(address);
  });
});
