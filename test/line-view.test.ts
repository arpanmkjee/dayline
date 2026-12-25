import { env } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type LineProject, viewLine } from '../src/projects/line-view';
import type { Project } from '../src/projects/repository';
import { progressOf } from '../src/projects/sky';
import { addCustomer, addProject, type Browser, catchEmails, signInPerson } from './helpers';

const project = (more: Partial<LineProject> = {}): LineProject => ({
  startDate: '2027-01-20',
  dayCount: null,
  finishedOn: null,
  archivedOn: null,
  ...more,
});

describe('the days on the line', () => {
  it('are all days of a project of up to 60 days', () => {
    expect(viewLine(project({ dayCount: 60 }), '2027-02-01')).toEqual({
      first: 1,
      last: 60,
      current: 13,
      picked: 13,
      months: null,
    });
  });

  it('start with the day when the project finished, with the sun on the last day', () => {
    const finished = project({ dayCount: 21, finishedOn: '2027-02-07' });
    expect(viewLine(finished, '2027-03-01')).toMatchObject({ picked: 19, current: 21 });
  });

  it('are one month of a longer project, cut at its first and last day', () => {
    // January 20 to April 19.
    const long = project({ dayCount: 90 });
    const view = (today: string, picked?: number) => viewLine(long, today, { picked });
    expect(view('2027-01-25')).toEqual({
      first: 1,
      last: 12,
      current: 6,
      picked: 6,
      months: { shown: '2027-01', previous: null, next: 13 },
    });
    expect(view('2027-02-10')).toMatchObject({ first: 13, last: 40, current: 22 });
    expect(view('2027-04-10').months).toEqual({ shown: '2027-04', previous: 41, next: null });
    expect(view('2027-04-10')).toMatchObject({ first: 72, last: 90 });
    // Before the start and after the end, the nearest month stays.
    expect(view('2026-11-01').months?.shown).toBe('2027-01');
    expect(view('2027-08-01')).toMatchObject({ current: 90, months: { shown: '2027-04' } });
  });

  it('are those of the month with the picked day, and lead back to today', () => {
    const view = viewLine(project({ dayCount: 90 }), '2027-02-10', { picked: 45 });
    expect(view.months).toEqual({ shown: '2027-03', previous: 22, next: 72 });
    expect(view).toMatchObject({ picked: 45, current: 22 });
  });

  it('go on without an end date, up to the month of the last planned date', () => {
    const today = '2028-02-10';
    expect(viewLine(project(), today).months).toMatchObject({ shown: '2028-02', next: null });
    const planned = viewLine(project(), today, { dates: ['2028-03-05'] });
    expect(planned.months?.next).not.toBeNull();
    // An address with a day that is too far shows the last month.
    const far = viewLine(project(), today, { dates: ['2028-03-05'], picked: 36_500 });
    expect(far.months).toMatchObject({ shown: '2028-03', next: null });
  });

  it.each([
    [{ finishedOn: '2027-03-10' }],
    [{ archivedOn: '2027-03-10' }],
    [{ finishedOn: '2027-03-10', dayCount: 180 }],
  ])('stay in the last month after the end: %o', (more) => {
    const view = viewLine(project(more), '2027-12-01');
    expect(view).toMatchObject({ last: 50, current: 50 });
    expect(view.months).toMatchObject({ shown: '2027-03', next: null });
  });
});

it('the sun rises again each month when there is no end date', () => {
  const at = (today: string) => progressOf(project() as Project, today);
  expect([at('2027-01-01'), at('2027-02-01'), at('2027-02-28')]).toEqual([0, 0, 1]);
});

describe('the page of a project without an end date', () => {
  let lina: Browser;
  let path: string;

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date('2028-02-10T12:00:00Z'), toFake: ['Date'] });
    catchEmails();
    const id = await addProject('Support', await addCustomer('Fern & Fold', 'lina@fernfold.test'));
    await env.DB.prepare('UPDATE projects SET day_count = NULL').run();
    path = `/projects/${id}`;
    lina = await signInPerson('lina@fernfold.test');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const html = async (address = path) => (await lina.get(address)).text();

  it('shows this month, without a number of days', async () => {
    const page = await html();
    expect(page).toContain('<strong>February 2028</strong>');
    expect(page.match(/<li class="line-day/g)).toHaveLength(29);
    expect(page).toContain('sun-disk');
    expect(page).not.toMatch(/Day \d/);
    expect(page).not.toContain('null');
  });

  it('shows an earlier month without the sun', async () => {
    const page = await html(`${path}?day=1`);
    expect(page).toContain('<strong>January 2027</strong>');
    expect(page).toContain('<strong>Wed, Jan 6, 2027.</strong>');
    expect(page).not.toContain('sun-disk');
  });

  it('is on the list of projects', async () => {
    const page = await html('/projects');
    expect(page).toContain('<span>February 2028</span>');
    expect(page.match(/class="dot /g)).toHaveLength(29);
  });
});
