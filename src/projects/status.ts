import { en, endSentence, type Words } from '../i18n';
import { groupByPhase, nextPhase } from '../plan/phases';
import type { Milestone, Plan } from '../plan/repository';
import { dayOfDate, formatDate } from './days';
import type { Project } from './repository';

export type Result = 'kept' | 'moved' | 'late' | 'open';

/** What became of an agreed date. Only the agency can say that a date was kept. */
export function resultOf({ status, movedFrom, wasLate }: Milestone): Result {
  if (status === 'planned') return 'open';
  if (status === 'late') return 'late';
  if (movedFrom) return 'moved';
  return wasLate ? 'late' : 'kept';
}

interface StatusProps {
  project: Pick<Project, 'startDate' | 'dayCount' | 'finishedOn' | 'archivedOn'>;
  plan: Pick<Plan, 'milestones' | 'phases' | 'features'>;
  /** The titles of what the agency needs from the customer. */
  waiting: string[];
  today: string;
}

/** The first date that is still open: a late one, or the next one that is planned. */
export const nextMilestone = (milestones: Milestone[], today: string) =>
  milestones.find(
    ({ status, date }) => status === 'late' || (status === 'planned' && date >= today),
  );

/** The next thing with a date: a date of its own, or else the next phase. */
export function nextStep(plan: StatusProps['plan'], today: string, t: Words = en) {
  const milestone = nextMilestone(plan.milestones, today);
  if (milestone) return milestone;
  const phase = nextPhase(plan, today);
  return phase?.endsOn
    ? { title: t.status.phaseReady(phase.title), date: phase.endsOn }
    : undefined;
}

/** A date less than a week away is easier to understand as a day of the week. */
function describeSoon(date: string, today: string, t: Words): string {
  const days = dayOfDate(today, date) - 1;
  if (days === 0) return t.status.today;
  if (days === 1) return t.status.tomorrow;
  if (days > 6) return t.status.on(formatDate(date, t, today));
  const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString(t.locale, {
    weekday: 'long',
    timeZone: 'UTC',
  });
  return t.status.on(weekday);
}

/**
 * The state of the project in one line, for someone who reads nothing else. It
 * says "On track" only when that is certain: a date that has passed and that
 * the agency did not confirm, or a phase that is not ready on its date, makes it
 * silent about this.
 */
export function describeStatus(
  { project, plan, waiting, today }: StatusProps,
  words: Words = en,
): string {
  const t = words.status;
  const { milestones } = plan;
  const { startDate, dayCount, finishedOn, archivedOn } = project;
  if (finishedOn) {
    const allKept =
      milestones.length > 0 && milestones.every((milestone) => resultOf(milestone) === 'kept');
    return allKept ? `${t.done} ${t.allKept}` : t.done;
  }
  if (archivedOn) return '';

  const parts: string[] = [];
  const day = dayOfDate(startDate, today);
  const [late, ...moreLate] = milestones.filter(({ status }) => status === 'late');
  const isUnconfirmed =
    milestones.some(({ status, date }) => status === 'planned' && date < today) ||
    groupByPhase(plan, true).some(
      ({ phase, state }) => phase?.endsOn && phase.endsOn < today && state !== 'done',
    );
  const planned = milestones.find(({ status, date }) => status === 'planned' && date >= today);
  const next: { title: string; date: string; movedFrom?: string | null } | undefined =
    planned ?? (late ? undefined : nextStep(plan, today, words));
  if (day < 1) {
    parts.push(t.starts(describeSoon(startDate, today, words)));
  } else if (late) {
    parts.push(moreLate.length === 0 ? t.late(late.title) : t.lateCount(moreLate.length + 1));
  } else if (next && !isUnconfirmed && (dayCount === null || day <= dayCount)) {
    parts.push(t.onTrack);
  }
  if (next && !(day < 1 && next.date === startDate)) {
    const moved = next.movedFrom && formatDate(next.movedFrom, words, today);
    const when = describeSoon(next.date, today, words);
    parts.push(moved ? t.nextMoved(next.title, when, moved) : t.next(next.title, when));
  }

  const [first, ...others] = waiting;
  if (!first) parts.push(t.needNothing);
  else parts.push(others.length === 0 ? t.needOne(first) : t.needCount(others.length + 1));
  return parts.map(endSentence).join(' ');
}
