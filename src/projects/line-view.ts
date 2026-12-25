import { dateOfDay, dayOfDate, lastDateOfMonth, monthOf } from './days';
import type { Project } from './repository';

/** A longer project shows one month at a time, because a client cannot read more dots. */
export const MAX_FULL_LINE = 60;

export type LineProject = Pick<Project, 'startDate' | 'dayCount' | 'finishedOn' | 'archivedOn'>;

/** The part of the project that the line of days shows. All days are project days. */
export interface LineView {
  first: number;
  last: number;
  /** The day where the project stands: today, or the nearest day that the project has. */
  current: number;
  /** The day that the text below the line describes. */
  picked: number;
  /** Only for a project that shows one month at a time. */
  months: { shown: string; previous: number | null; next: number | null } | null;
}

const clamp = (day: number, last: number) => Math.min(Math.max(day, 1), last);

/** The last day that the line can reach. */
function lastDayOf(project: LineProject, current: string, dates: string[]): number {
  const { startDate, dayCount, finishedOn, archivedOn } = project;
  const ended = finishedOn ?? (dayCount === null ? archivedOn : null);
  if (ended) return clamp(dayOfDate(startDate, ended), dayCount ?? Number.POSITIVE_INFINITY);
  if (dayCount !== null) return dayCount;
  // Without an end date, the line reaches the month of the last date that is planned.
  const furthest = [startDate, current, ...dates].sort().at(-1) as string;
  return dayOfDate(startDate, lastDateOfMonth(furthest));
}

export function viewLine(
  project: LineProject,
  today: string,
  { picked = null, dates = [] }: { picked?: number | null; dates?: string[] } = {},
): LineView {
  const { startDate, dayCount, finishedOn, archivedOn } = project;
  if (dayCount !== null && dayCount <= MAX_FULL_LINE) {
    // The text below the line starts with today, or with the day when the project finished.
    const current = clamp(dayOfDate(startDate, finishedOn ?? today), dayCount);
    return {
      first: 1,
      last: dayCount,
      current: finishedOn ? dayCount : current,
      picked: picked ?? current,
      months: null,
    };
  }
  const now = finishedOn ?? archivedOn ?? today;
  const end = lastDayOf(project, now, dates);
  const current = clamp(dayOfDate(startDate, now), end);
  const shownDay = clamp(picked ?? current, end);
  const shown = monthOf(dateOfDay(startDate, shownDay));
  const first = Math.max(dayOfDate(startDate, `${shown}-01`), 1);
  const last = Math.min(dayOfDate(startDate, lastDateOfMonth(`${shown}-01`)), end);
  /** The first day of another month, or the present day in the present month. */
  const enter = (day: number) => {
    const month = monthOf(dateOfDay(startDate, day));
    return month === monthOf(dateOfDay(startDate, current))
      ? current
      : Math.max(dayOfDate(startDate, `${month}-01`), 1);
  };
  return {
    first,
    last,
    current,
    picked: shownDay,
    months: {
      shown,
      previous: first > 1 ? enter(first - 1) : null,
      next: last < end ? enter(last + 1) : null,
    },
  };
}
