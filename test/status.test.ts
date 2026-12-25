import { describe, expect, it } from 'vitest';
import type { Feature, Milestone, Phase } from '../src/plan/repository';
import { colorsAt } from '../src/projects/sky';
import { describeStatus } from '../src/projects/status';

const project = { startDate: '2027-01-06', dayCount: 21, finishedOn: null, archivedOn: null };
const milestone = (title: string, date: string, more: Partial<Milestone> = {}): Milestone => ({
  id: title,
  title,
  date,
  kind: 'commitment',
  status: 'planned',
  movedFrom: null,
  wasLate: 0,
  ...more,
});
const demo = milestone('First demo', '2027-01-12', { status: 'done' });
const launch = milestone('Launch', '2027-01-26');
const logo = { title: 'Final logo' };

const status = (
  milestones: Milestone[],
  {
    requests = [logo],
    today = '2027-01-19',
    phases = [],
    features = [],
    ...more
  }: Record<string, unknown> = {},
) =>
  describeStatus({
    project: { ...project, ...more },
    plan: { milestones, phases: phases as Phase[], features: features as Feature[] },
    waiting: (requests as (typeof logo)[]).map(({ title }) => title),
    today: today as string,
  });

describe('the status sentence', () => {
  it('says that the project is on track, what is next and what is needed', () => {
    expect(status([demo, launch])).toBe(
      'On track. Next: Launch, on Tue, Jan 26. We need one thing from you: Final logo.',
    );
    expect(status([launch], { today: '2027-01-22', requests: [] })).toBe(
      'On track. Next: Launch, on Tuesday. We need nothing from you.',
    );
    expect(status([launch], { today: '2027-01-26', requests: [logo, logo] })).toBe(
      'On track. Next: Launch, today. We need 2 things from you.',
    );
  });

  it('uses the phases when there are no other dates', () => {
    const phase = (id: string, endsOn: string) =>
      ({ id, title: id, endsOn, source: null, isHidden: false }) as Phase;
    const feature = (phaseId: string, done: boolean) =>
      ({ id: phaseId, title: 'A', phaseId, status: done ? 'done' : 'planned' }) as Feature;
    const phases = [phase('Design', '2027-01-15'), phase('Build', '2027-01-25')];
    expect(
      status([], {
        phases,
        features: [feature('Design', true), feature('Build', false)],
        requests: [],
      }),
    ).toBe('On track. Next: Build ready, on Monday. We need nothing from you.');
    // A phase that is not ready on its date is not "on track".
    expect(
      status([], {
        phases,
        features: [feature('Design', false), feature('Build', false)],
        requests: [],
      }),
    ).toBe('Next: Build ready, on Monday. We need nothing from you.');
  });

  it('tells the truth about late and moved dates', () => {
    const late = milestone('Checkout', '2027-01-15', { status: 'late' });
    const moved = { ...launch, movedFrom: '2027-01-25' };
    expect(status([late, moved], { requests: [] })).toBe(
      'Checkout is late. Next: Launch, on Tue, Jan 26, moved from Mon, Jan 25. We need nothing from you.',
    );
    expect(status([late, late], { requests: [] })).toMatch(/^2 dates are late\./);
  });

  it.each([
    [
      'a date has passed that nobody confirmed',
      [{ ...demo, status: 'planned' as const }, launch],
      {},
    ],
    ['there are no dates', [], {}],
    ['the last day has passed', [launch], { dayCount: 5 }],
    ['the project did not start', [launch], { startDate: '2027-01-20' }],
  ])('does not say "On track" when %s', (_, milestones, more) => {
    expect(status(milestones, more)).not.toContain('On track');
  });

  it('says that the work is done, and praises kept dates only when all were kept', () => {
    const finishedOn = '2027-01-19';
    expect(status([demo], { finishedOn })).toBe('The work is done. Every date was kept.');
    expect(status([demo, launch], { finishedOn })).toBe('The work is done.');
    expect(status([], { finishedOn })).toBe('The work is done.');
  });

  it('does not praise a date that was late or moved', () => {
    const finishedOn = '2027-01-19';
    for (const more of [{ wasLate: 1 }, { movedFrom: '2027-01-11' }]) {
      expect(status([{ ...demo, ...more }], { finishedOn })).toBe('The work is done.');
    }
  });

  it('can be on track without an end date', () => {
    expect(status([launch], { dayCount: null, requests: [] })).toMatch(/^On track\./);
  });

  it('is silent for a project that was archived before its end', () => {
    expect(status([launch], { archivedOn: '2027-01-19' })).toBe('');
  });
});

it('the sky has the same color at the top on every day', () => {
  for (const progress of [0, 0.3, 0.65, 0.8, 1]) {
    expect(colorsAt(progress).sky[0]).toBe('#1b2140');
  }
});
