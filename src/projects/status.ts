import type { Milestone } from '../plan/repository';
import type { Request } from '../requests/repository';
import { dayOfDate, formatDate } from './days';
import type { Project } from './repository';

interface StatusProps {
  project: Pick<Project, 'startDate' | 'dayCount' | 'finishedOn' | 'archivedOn'>;
  milestones: Milestone[];
  requests: Request[];
  today: string;
}

/** The first date that is still open: a late one, or the next one that is planned. */
export const nextMilestone = (milestones: Milestone[], today: string) =>
  milestones.find(
    ({ status, date }) => status === 'late' || (status === 'planned' && date >= today),
  );

/** A date less than a week away is easier to understand as a day of the week. */
function describeSoon(date: string, today: string): string {
  const days = dayOfDate(today, date) - 1;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days > 6) return `on ${formatDate(date)}`;
  const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  });
  return `on ${weekday}`;
}

/**
 * The state of the project in one line, for someone who reads nothing else. It
 * says "On track" only when that is certain: a date that has passed and that
 * the agency did not confirm makes it silent about this.
 */
export function describeStatus({ project, milestones, requests, today }: StatusProps): string {
  const { startDate, dayCount, finishedOn, archivedOn } = project;
  if (finishedOn) {
    const allKept =
      milestones.length > 0 &&
      milestones.every(({ status, movedFrom }) => status === 'done' && !movedFrom);
    return allKept ? 'The work is done. Every date was kept.' : 'The work is done.';
  }
  if (archivedOn) return '';

  const parts: string[] = [];
  const day = dayOfDate(startDate, today);
  const late = milestones.filter(({ status }) => status === 'late');
  const isUnconfirmed = milestones.some(({ status, date }) => status === 'planned' && date < today);
  const next = milestones.find(({ status, date }) => status === 'planned' && date >= today);
  if (day < 1) {
    parts.push(`The project starts ${describeSoon(startDate, today)}.`);
  } else if (late.length > 0) {
    parts.push(late.length === 1 ? `${late[0]?.title} is late.` : `${late.length} dates are late.`);
  } else if (next && !isUnconfirmed && day <= dayCount) {
    parts.push('On track.');
  }
  if (next && !(day < 1 && next.date === startDate)) {
    const moved = next.movedFrom ? `, moved from ${formatDate(next.movedFrom)}` : '';
    parts.push(`Next: ${next.title}, ${describeSoon(next.date, today)}${moved}.`);
  }

  const open = requests.filter(({ receivedOn }) => !receivedOn);
  if (open.length === 0) parts.push('We need nothing from you.');
  else if (open.length === 1) parts.push(`We need one thing from you: ${open[0]?.title}.`);
  else parts.push(`We need ${open.length} things from you.`);
  return parts.join(' ');
}
