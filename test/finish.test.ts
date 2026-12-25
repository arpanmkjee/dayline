import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readPlan, setMilestoneStatus } from '../src/plan/repository';
import type { Project } from '../src/projects/repository';
import { pictureFacts } from '../src/share/picture';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  fillProject,
  type ProjectItems,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';

describe('a finished project', () => {
  let project: string;
  let path: string;
  let items: ProjectItems;
  let owner: Browser;
  let lina: Browser;

  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  const setDate = (status: string) =>
    owner.post(`${path}/dates/${items.dateId}/status`, { status });
  const finish = () => owner.post(`${path}/finished`, { status: 'finished' });

  beforeEach(async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-24T12:00:00Z'), toFake: ['Date'] });
    catchEmails();
    project = await addProject('Shop', await addCustomer('Fern & Fold', LINA));
    path = `/projects/${project}`;
    items = await fillProject(project);
    owner = await signInOwner();
    lina = await signInPerson(LINA);
  });

  it('shows the days, the updates and the dates, to everyone who can read it', async () => {
    await setDate('done');
    expect(await html(lina)).toContain('What is next?');
    await finish();
    const token = await env.DB.prepare('SELECT share_token FROM projects').first('share_token');
    const pages = [await html(lina), await html(owner), await html(new Browser(), `/p/${token}`)];
    for (const page of pages) {
      expect(page).toContain('19 days');
      expect(page).toContain('Planned: 21 days');
      expect(page).toContain('1 update<');
      expect(page).toContain('1 of 1 kept');
      expect(page).not.toContain('What is next?');
    }
    await owner.post(`${path}/finished`, { status: 'open' });
    expect(await html(lina)).toContain('What is next?');
    expect(await html(lina)).not.toContain('How long did it take?');
  });

  it('does not count a draft as an update', async () => {
    await env.DB.prepare('UPDATE updates SET published_at = NULL, published_on = NULL').run();
    await finish();
    expect(await html(owner)).not.toContain('1 update<');
    expect(await html(owner)).toContain('No updates yet');
  });

  it('counts no day that did not happen, when it finished before its start', async () => {
    await env.DB.prepare("UPDATE projects SET start_date = '2027-02-01'").run();
    await finish();
    expect(await html(lina)).toContain('>1 day<');
  });

  it('says when it started, when it had no end date', async () => {
    await env.DB.prepare('UPDATE projects SET day_count = NULL').run();
    await finish();
    expect(await html(lina)).toContain('Started Wed, Jan 6');
    expect(await html(lina)).not.toContain('Planned: ');
  });

  it('never calls a date kept that nobody confirmed', async () => {
    await finish();
    expect(await html(lina)).toContain('0 of 1 kept');
    expect(await html(lina)).toContain('1 not confirmed');
    expect(await html(lina)).not.toContain('Say below');
    expect(await html(owner)).toContain('Say below what happened');
  });

  it('remembers that a date was late, until the agency takes it back', async () => {
    await setDate('late');
    await setDate('done');
    await finish();
    expect(await html(lina)).toContain('1 late');
    expect(await html(lina)).toContain('Done, but late');
    await setDate('planned');
    await setDate('done');
    expect(await html(lina)).toContain('1 of 1 kept');
  });

  it('shows a moved date as moved, also when it was late first', async () => {
    await setDate('late');
    await owner.post(`${path}/dates/${items.dateId}/move`, { date: '2027-01-20' });
    await setDate('done');
    await finish();
    expect(await html(lina)).toContain('0 of 1 kept');
    expect(await html(lina)).toContain('1 moved');
    expect(await html(lina)).not.toContain('1 late');
  });

  it('still shows what the customer must do, and nothing when all is done', async () => {
    await finish();
    expect(await html(lina)).toContain('What do you need from me?');
    await env.DB.prepare('DELETE FROM requests').run();
    await env.DB.prepare('DELETE FROM approvals').run();
    expect(await html(lina)).not.toContain('What do you need from me?');
  });

  it.each([
    ['de', '19 Tage', '1 von 1 eingehalten'],
    ['ar', 'عدد الأيام: 19', 'تم الالتزام: 1 من 1'],
  ])('is in the language of the customer: %s', async (language, days, kept) => {
    await setMilestoneStatus(env.DB, project, items.dateId, 'done');
    await finish();
    await env.DB.prepare('UPDATE users SET language = ? WHERE email = ?')
      .bind(language, LINA)
      .run();
    const page = await html(lina);
    expect(page).toContain(days);
    expect(page).toContain(kept);
    expect((await readPlan(env.DB, project)).milestones[0]?.wasLate).toBe(0);
  });

  it('has a picture for the agency only', async () => {
    const member = await signInMember('sam@northlight.test', project);
    for (const browser of [owner, member]) {
      expect(await html(browser)).toContain('data-picture=');
      // Both names stay off until someone selects them.
      expect(await html(browser)).not.toMatch(/name="show(Project|Customer)"[^>]*checked/);
    }
    expect(await html(lina)).not.toContain('data-picture=');
    await owner.post(`${path}/archived`, { status: 'archived' });
    expect(await html(owner)).not.toContain('data-picture=');
  });
});

describe('the picture', () => {
  const facts = (more: Partial<Project>, today: string) =>
    pictureFacts(
      {
        startDate: '2027-01-06',
        dayCount: 21,
        finishedOn: null,
        archivedOn: null,
        ...more,
      } as Project,
      today,
    );

  it('shows each day of a short project', () => {
    expect(facts({}, '2027-01-19')).toEqual({
      title: 'Day 14',
      detail: 'of 21',
      note: '',
      dots: 21,
      past: 13,
      isTodayLit: true,
    });
    expect(facts({}, '2027-01-01')).toMatchObject({ past: 0, isTodayLit: false });
    expect(facts({}, '2027-01-28')).toMatchObject({
      title: 'Day 23, planned 21',
      past: 21,
      isTodayLit: false,
    });
  });

  it('shows the full project when it is long, with one dot for more than one day', () => {
    expect(facts({ dayCount: 365 }, '2027-08-07')).toEqual({
      title: 'Day 214',
      detail: 'of 365',
      note: 'One dot for each week',
      dots: 53,
      past: 30,
      isTodayLit: true,
    });
    expect(facts({ dayCount: 730 }, '2029-01-04')).toMatchObject({
      note: 'One dot for each four weeks',
      dots: 27,
      past: 26,
      isTodayLit: true,
    });
  });

  it('shows the present month when there is no end date', () => {
    const support = { dayCount: null };
    expect(facts(support, '2027-02-10')).toMatchObject({
      title: 'February 2027',
      detail: '',
      dots: 28,
      past: 9,
    });
    // The project started on January 6.
    expect(facts(support, '2027-01-10')).toMatchObject({ dots: 26, past: 4 });
    expect(facts(support, '2026-12-20')).toMatchObject({ dots: 26, past: 0, isTodayLit: false });
  });

  it('shows all days of a finished project as past', () => {
    expect(facts({ finishedOn: '2027-01-24' }, '2027-01-24')).toMatchObject({
      title: 'Finished',
      detail: 'in 19 days',
      dots: 19,
      past: 19,
      isTodayLit: false,
    });
    expect(facts({ finishedOn: '2036-01-06', dayCount: null }, '2036-02-01')).toMatchObject({
      note: 'One dot for each year',
      dots: 10,
    });
  });
});
