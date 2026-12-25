import { useWords } from '../i18n';
import { formatDate, formatShortDate } from '../projects/days';
import type { PhaseGroup } from './phases';
import type { Feature, FeatureStatus, Phase } from './repository';

/** More parts than this are too narrow to read on a computer. */
const MAX_PARTS = 6;

/** A phase with its features. A roadmap never has the group without a phase. */
export type RoadmapPhase = PhaseGroup & { phase: Phase };

/** One phase, or some phases that share one part of the picture. */
export type RoadmapPart = { group: RoadmapPhase } | { packed: RoadmapPhase[]; isPast: boolean };

const isPhase = (group: PhaseGroup): group is RoadmapPhase => group.phase !== null;
const isDone = ({ state }: PhaseGroup) => state === 'done';

/** The phase that is open first: the current one, or else the first open one, or the last one. */
export const mainPhase = (groups: RoadmapPhase[]) =>
  groups.find(({ state }) => state === 'current') ??
  groups.find((group) => !isDone(group)) ??
  groups.at(-1);

/**
 * All phases, or six parts for a project with more: the oldest phases share one
 * part, and the phases that are far ahead share another one.
 */
export function arrange(groups: RoadmapPhase[]): RoadmapPart[] {
  const single = (group: RoadmapPhase): RoadmapPart => ({ group });
  const main = mainPhase(groups);
  if (groups.length <= MAX_PARTS || !main) return groups.map(single);
  // One phase before the main one stays in sight. A part for only one phase saves no space.
  const wanted = Math.min(groups.indexOf(main) - 1, groups.length - MAX_PARTS + 1);
  const start = wanted < 2 ? 0 : wanted;
  const slots = start > 0 ? MAX_PARTS - 1 : MAX_PARTS;
  const end = groups.length - start > slots ? start + slots - 1 : groups.length;
  const packed = (part: RoadmapPhase[], isPast: boolean): RoadmapPart[] =>
    part.length > 0 ? [{ packed: part, isPast }] : [];
  return [
    ...packed(groups.slice(0, start), true),
    ...groups.slice(start, end).map(single),
    ...packed(groups.slice(end), false),
  ];
}

const NIGHTS = 5;
const DAWNS = 5;

/** A place in a list of colors, so that the first and the last part get the first and the last color. */
const spread = (index: number, count: number, colors: number) =>
  count < 2 ? 0 : Math.round((index / (count - 1)) * (colors - 1));

/**
 * The colors of the parts: night for the finished ones, sunrise for the current
 * one, and daylight for the others. When all are finished, they are one sunrise.
 */
export function colorsOf(parts: RoadmapPart[]): string[] {
  const kinds = parts.map((part) => {
    if ('packed' in part) return part.packed.every(isDone) ? 'night' : 'dawn';
    if (part.group.state === 'done') return 'night';
    return part.group.state === 'current' ? 'sunrise' : 'dawn';
  });
  if (kinds.every((kind) => kind === 'night')) {
    return kinds.map((_, index) => `part-day-${spread(index, kinds.length, MAX_PARTS)}`);
  }
  const nights = kinds.filter((kind) => kind === 'night').length;
  const dawns = kinds.filter((kind) => kind === 'dawn').length;
  let night = 0;
  let dawn = 0;
  return kinds.map((kind) => {
    if (kind === 'night') {
      const index = night++;
      return `part-night-${nights > NIGHTS ? spread(index, nights, NIGHTS) : index}`;
    }
    return kind === 'dawn' ? `part-dawn-${spread(dawn++, dawns, DAWNS)}` : 'part-sunrise';
  });
}

const Mark = ({ status }: { status: FeatureStatus }) => (
  <svg class="part-mark" aria-hidden="true" width="22" height="22" viewBox="0 0 22 22">
    <circle cx="11" cy="11" r="9.5" class={status === 'done' ? 'part-mark-full' : undefined} />
    {status === 'done' && <path d="M6.6 11.4l3 3 5.8-6.4" />}
    {status === 'in_progress' && <path class="part-mark-half" d="M11 5.5a5.5 5.5 0 0 1 0 11z" />}
  </svg>
);

const Item = ({ title, status, note }: { title: string; status: FeatureStatus; note?: string }) => {
  const names = useWords().plan.featureStatus;
  return (
    <li>
      <Mark status={status} />
      <bdi>{title}</bdi>{' '}
      <small class={note || status === 'in_progress' ? undefined : 'visually-hidden'}>
        {note ?? names[status]}
      </small>
    </li>
  );
};

const Items = ({ features }: { features: Feature[] }) => (
  <ul class="part-items">
    {features.map(({ title, status }) => (
      <Item title={title} status={status} />
    ))}
  </ul>
);

const Progress = ({ done, total }: { done: number; total: number }) => (
  <div class="part-progress">
    <svg aria-hidden="true" width="100%" height="8">
      <rect width="100%" height="8" rx="4" opacity="0.2" />
      <rect width={`${((done / total) * 100).toFixed(1)}%`} height="8" rx="4" />
    </svg>
    <strong>{useWords().plan.partsReady(done, total)}</strong>
  </div>
);

interface PartProps {
  today: string;
  color: string;
  isOpen: boolean;
}

const PhasePart = ({ group, today, color, isOpen }: PartProps & { group: RoadmapPhase }) => {
  const words = useWords();
  const t = words.roadmap;
  const { phase, features, done, total, state } = group;
  const isLate = phase.endsOn !== null && phase.endsOn < today;
  const date = phase.endsOn && formatShortDate(phase.endsOn, words, today);
  const label = {
    done: t.finished,
    current: t.now,
    started: t.started,
    planned: date ? (isLate ? date : t.by(date)) : t.later,
  }[state];
  const when = phase.endsOn && formatDate(phase.endsOn, words, today);
  return (
    <li class={`part ${color}`}>
      <details name="roadmap" open={isOpen}>
        <summary>
          <span class={`part-label${state === 'planned' && date ? ' part-date' : ''}`}>
            {state === 'current' && <span class="part-now" />}
            {label}
          </span>
          <h3>
            <bdi>{phase.title}</bdi>
          </h3>
        </summary>
        <div class="part-body">
          {state !== 'done' && (
            <p class="part-when">
              {when ? (isLate ? t.wasPlanned(when) : t.readyBy(when)) : t.noDate}
            </p>
          )}
          {total > 0 && (state !== 'planned' || features.length === 0) && (
            <Progress done={done} total={total} />
          )}
          {features.length > 0 && <Items features={features} />}
          {total === 0 && <p>{words.plan.noFeatures}</p>}
        </div>
      </details>
    </li>
  );
};

const PackedPart = (props: PartProps & { packed: RoadmapPhase[]; isPast: boolean }) => {
  const { packed, isPast, today, color, isOpen } = props;
  const words = useWords();
  const t = words.roadmap;
  const statusOf = ({ state }: RoadmapPhase) =>
    state === 'done' || state === 'planned' ? state : 'in_progress';
  const noteOf = ({ phase, state }: RoadmapPhase) => {
    if (state === 'done') return undefined;
    return phase.endsOn ? formatShortDate(phase.endsOn, words, today) : t.noDate;
  };
  return (
    <li class={`part ${color}`}>
      <details name="roadmap" open={isOpen}>
        <summary>
          <span class="part-label">
            {packed.every(isDone) ? t.finished : isPast ? t.started : t.later}
          </span>
          <h3>{isPast ? t.phases(packed.length) : t.morePhases(packed.length)}</h3>
        </summary>
        <div class="part-body">
          <ul class="part-items">
            {packed.map((group) => (
              <Item title={group.phase.title} status={statusOf(group)} note={noteOf(group)} />
            ))}
          </ul>
        </div>
      </details>
    </li>
  );
};

/**
 * For the customer: the full project as one sky, from night to daylight. It
 * works without a script: a browser keeps only one part open at a time.
 */
export const Roadmap = ({ groups, today }: { groups: PhaseGroup[]; today: string }) => {
  const words = useWords();
  const t = words.roadmap;
  const phases = groups.filter(isPhase);
  const others = groups.find(({ phase }) => phase === null);
  const parts = arrange(phases);
  const colors = colorsOf(parts);
  const main = mainPhase(phases);
  const current = phases.findIndex(({ state }) => state === 'current');
  return (
    <section class="roadmap" aria-labelledby="roadmap">
      <div class="heading-row">
        <h2 id="roadmap">{t.title}</h2>
        {current >= 0 && <strong>{t.phaseOf(current + 1, phases.length)}</strong>}
        {phases.every(isDone) && <strong>{t.allFinished}</strong>}
      </div>
      <div class="road">
        <ol>
          {parts.map((part, index) => {
            const color = colors[index] as string;
            return 'packed' in part ? (
              <PackedPart {...part} today={today} color={color} isOpen={false} />
            ) : (
              <PhasePart {...part} today={today} color={color} isOpen={part.group === main} />
            );
          })}
        </ol>
        <svg
          class="road-hills"
          aria-hidden="true"
          viewBox="0 0 1200 112"
          preserveAspectRatio="none"
        >
          <path
            d="M0 52C110 18 210 46 330 66S560 34 700 58S960 88 1200 30V112H0Z"
            fill="#b9606c"
            opacity="0.24"
          />
          <path
            d="M0 88C140 58 260 84 420 90S720 66 860 84S1080 92 1200 70V112H0Z"
            fill="#8a4766"
            opacity="0.34"
          />
        </svg>
      </div>
      {others && (
        <div class="road-others">
          <h3>{words.plan.otherFeatures}</h3>
          <Items features={others.features} />
        </div>
      )}
    </section>
  );
};
