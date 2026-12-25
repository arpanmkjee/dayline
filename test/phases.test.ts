import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { groupByPhase } from '../src/plan/phases';
import { type FeatureStatus, readPlan } from '../src/plan/repository';
import { arrange, colorsOf, type RoadmapPhase } from '../src/plan/roadmap';
import {
  addCustomer,
  addProject,
  type Browser,
  catchEmails,
  signInOwner,
  signInPerson,
} from './helpers';

/** Phases by their features: p is planned, i is in progress, d is done. */
function statesOf(phases: string[], isRunning = true) {
  const status: Record<string, FeatureStatus> = { p: 'planned', i: 'in_progress', d: 'done' };
  const plan = {
    phases: phases.map((_, index) => ({
      id: String(index),
      title: '',
      endsOn: null,
      source: null,
      isHidden: false,
    })),
    features: phases.flatMap((letters, index) =>
      [...letters].map((letter) => ({
        id: '',
        title: '',
        status: status[letter] as FeatureStatus,
        phaseId: String(index),
      })),
    ),
  };
  return groupByPhase(plan, isRunning).map(({ state }) => state);
}

it.each([
  ['the first phase of a new project', ['pp', 'p'], ['current', 'planned']],
  ['the phase after a finished one', ['dd', 'pp', 'p'], ['done', 'current', 'planned']],
  ['the phase where work started', ['pp', 'ip'], ['planned', 'current']],
  ['the earlier of two that started', ['dp', 'i'], ['current', 'started']],
  ['no phase without features', ['', 'p'], ['planned', 'current']],
  ['no phase when all are finished', ['d', 'dd'], ['done', 'done']],
])('the current phase is %s', (_name, phases, states) => {
  expect(statesOf(phases)).toEqual(states);
});

it('there is no current phase while the project does not run', () => {
  expect(statesOf(['d', 'ip'], false)).toEqual(['done', 'started']);
});

describe('the roadmap', () => {
  /** One letter for each phase: d(one), c(urrent) or p(lanned). */
  const roadmap = (letters: string) =>
    [...letters].map(
      (letter, index): RoadmapPhase => ({
        phase: {
          id: String(index),
          title: String(index + 1),
          endsOn: null,
          source: null,
          isHidden: false,
        },
        features: [],
        done: 0,
        total: 0,
        state: letter === 'd' ? 'done' : letter === 'c' ? 'current' : 'planned',
      }),
    );
  const partsOf = (letters: string) =>
    arrange(roadmap(letters)).map((part) =>
      'packed' in part
        ? `${part.packed[0]?.phase.title}-${part.packed.at(-1)?.phase.title}`
        : part.group.phase.title,
    );

  it.each([
    ['shows up to six phases', 'ddcppp', ['1', '2', '3', '4', '5', '6']],
    ['packs both ends', 'ddddddcppppp', ['1-5', '6', '7', '8', '9', '10-12']],
    ['packs only the end at the start', 'cpppppp', ['1', '2', '3', '4', '5', '6-7']],
    ['packs only the start at the end', 'ddddddcp', ['1-3', '4', '5', '6', '7', '8']],
    ['packs the oldest when all are finished', 'dddddddd', ['1-3', '4', '5', '6', '7', '8']],
  ])('%s', (_name, letters, parts) => {
    expect(partsOf(letters)).toEqual(parts);
  });

  it.each([
    ['dcpp', ['night-0', 'sunrise', 'dawn-0', 'dawn-4']],
    ['pp', ['dawn-0', 'dawn-4']],
    ['ddd', ['day-0', 'day-3', 'day-5']],
  ])('goes from night to daylight in %s', (letters, colors) => {
    expect(colorsOf(arrange(roadmap(letters)))).toEqual(
      colors.map((color) => (color === 'sunrise' ? 'part-sunrise' : `part-${color}`)),
    );
  });
});

describe('phases', () => {
  let owner: Browser;
  let lina: Browser;
  let project: string;
  let path: string;

  const plan = (id = project) => readPlan(env.DB, id);
  const html = async (browser: Browser) => (await browser.get(path)).text();
  const phaseId = async (title: string) =>
    (await plan()).phases.find((phase) => phase.title === title)?.id as string;
  const addFeature = async (title: string, phase = '') =>
    owner.post(`${path}/features`, { title, phase: phase && (await phaseId(phase)) });

  beforeEach(async () => {
    catchEmails();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-19T12:00:00Z') });
    project = await addProject('Portal', await addCustomer('Fern & Fold', 'lina@fernfold.test'));
    path = `/projects/${project}`;
    owner = await signInOwner();
    lina = await signInPerson('lina@fernfold.test');
  });

  const addPhases = async () => {
    await owner.post(`${path}/phases`, { title: 'Design', date: '' });
    await owner.post(`${path}/phases`, { title: 'Build', date: '2027-02-10' });
  };

  it('leave a project without them as it was', async () => {
    await addFeature('Checkout');
    const page = await html(lina);
    expect(page).toContain('<bdi>Checkout</bdi>');
    expect(page).toContain('What you get');
    expect(page).not.toContain('id="roadmap"');
  });

  it('show the customer the current phase open, and the others closed', async () => {
    await addPhases();
    await addFeature('Sketches', 'Design');
    await addFeature('Checkout', 'Build');
    await addFeature('Search', 'Build');
    await addFeature('Training');
    const [sketches, checkout] = (await plan()).features;
    await owner.post(`${path}/features/status`, {
      [`status-${sketches?.id}`]: 'done',
      [`status-${checkout?.id}`]: 'done',
    });
    const page = await html(lina);
    const parts = page.split('<li class="part ').slice(1);
    expect(parts.map((part) => / open[ =>]/.test(part))).toEqual([false, true]);
    expect(parts[0]).toContain('Finished');
    expect(parts[1]).toContain('Now');
    expect(parts[1]).toContain('Ready by Wed, Feb 10');
    expect(parts[1]).toContain('1 of 2 parts ready');
    expect(page).toContain('Phase 2 of 2');
    const others = page.split('Also included')[1]?.split('</section>')[0];
    expect(others).toContain('Training');
    expect(page).not.toContain('What you get');
    expect(page).not.toContain('/phases');
  });

  it('never say that a phase will be ready on a date in the past', async () => {
    await owner.post(`${path}/phases`, { title: 'Design', date: '2027-01-12' });
    await addFeature('Sketches', 'Design');
    const page = await html(lina);
    expect(page).toContain('Was planned for Tue, Jan 12');
    expect(page).not.toContain('Ready by');
  });

  it('answer what is next, when the project has no other date', async () => {
    await addPhases();
    await addFeature('Checkout', 'Build');
    expect(await html(lina)).toContain('Wed, Feb 10, in 22 days');
    await owner.post(`${path}/dates`, { title: 'Demo', kind: 'commitment', date: '2027-01-21' });
    expect(await html(lina)).not.toContain('Wed, Feb 10, in 22 days');
  });

  it('take features from other phases, and give them back', async () => {
    await addPhases();
    await addFeature('Checkout', 'Build');
    const [feature] = (await plan()).features;
    const move = (value: string) =>
      owner.post(`${path}/features/status`, { [`status-${feature?.id}`]: value });
    await move(`phase:${await phaseId('Design')}`);
    expect((await plan()).features[0]?.phaseId).toBe(await phaseId('Design'));
    await move('phase:');
    expect((await plan()).features).toEqual([{ ...feature, phaseId: null }]);
  });

  it('change their name, date and order', async () => {
    await addPhases();
    await owner.post(`${path}/phases`, { title: 'Launch', date: '' });
    const id = await phaseId('Launch');
    const save = (move: string) =>
      owner.post(`${path}/phases/${id}`, { title: 'Go live', date: '2027-03-01', move });
    await save('up');
    const titles = async () => (await plan()).phases.map(({ title }) => title);
    expect(await titles()).toEqual(['Design', 'Go live', 'Build']);
    await save('up');
    await save('up');
    expect(await titles()).toEqual(['Go live', 'Design', 'Build']);
    expect((await plan()).phases[0]?.endsOn).toBe('2027-03-01');
  });

  it('keep the features when they are removed', async () => {
    await addPhases();
    await addFeature('Checkout', 'Build');
    await owner.post(`${path}/phases/${await phaseId('Build')}/remove`);
    const { phases, features } = await plan();
    expect(phases.map(({ title }) => title)).toEqual(['Design']);
    expect(features).toMatchObject([{ title: 'Checkout', phaseId: null }]);
  });

  it('never belong to a feature of another project', async () => {
    await addPhases();
    const other = await addProject('Other');
    await owner.post(`/projects/${other}/features`, {
      title: 'Search',
      phase: await phaseId('Build'),
    });
    const [feature] = (await plan(other)).features;
    expect(feature?.phaseId).toBe(null);
    await owner.post(`/projects/${other}/features/status`, {
      [`status-${feature?.id}`]: `phase:${await phaseId('Build')}`,
    });
    expect((await plan(other)).features[0]?.phaseId).toBe(null);
  });

  it('need a name and a real date, and keep what was typed', async () => {
    const response = await owner.post(`${path}/phases`, { title: '', date: '2027-02-30' });
    expect(response.status).toBe(422);
    const page = await response.text();
    expect(page).toContain('Enter a name for the phase.');
    expect(page).toContain('Enter a date, or leave this empty.');
    expect((await plan()).phases).toEqual([]);
  });
});
