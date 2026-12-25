import { useWords } from '../i18n';
import type { Project } from '../projects/repository';
import type { Update } from './repository';

export const MAX_HOURS = 1000;

/** Takes "2.5" and "2,5", with at most two decimals. Null when it is not a number of hours. */
export function parseHours(value: string): number | null {
  if (!/^\d{1,4}([.,]\d{1,2})?$/.test(value)) return null;
  const hours = Number(value.replace(',', '.'));
  return hours > 0 && hours <= MAX_HOURS ? hours : null;
}

/** Empty is fine, because the hours are always optional. */
export const checkHours = (value: string): string | undefined =>
  value && parseHours(value) === null
    ? `Enter a number up to ${MAX_HOURS}, such as 2.5, or leave this empty.`
    : undefined;

interface Entry {
  id: string;
  title: string;
  hours: number;
  /** Such as "2027-01". */
  month: string;
}

interface HoursProps {
  project: Project;
  updates: Update[];
  /** For a visitor with the public link, who must sign in to see the hours. */
  isShared: boolean;
  today: string;
}

/**
 * The month of the main line. A project that has ended stays in its last month,
 * because "0 hours" in the present month would say nothing.
 */
function mainMonth({ finishedOn, archivedOn }: Project, entries: Entry[], today: string): string {
  const end = finishedOn ?? archivedOn;
  if (!end) return today.slice(0, 7);
  const newest = entries[0]?.month;
  const last = end.slice(0, 7);
  return newest && newest > last ? newest : last;
}

const sum = (entries: Entry[]) => entries.reduce((total, { hours }) => total + hours, 0);

/**
 * One line with the hours of the published updates, for the project or for this
 * month. A click shows them for each update, and the months before.
 */
export const HoursUsed = ({ project, updates, isShared, today }: HoursProps) => {
  const t = useWords();
  if (!project.showHours) return null;
  const { agreedHours, hoursMonthly } = project;
  const entries = updates.flatMap(({ id, title, hours, publishedOn }) =>
    publishedOn && hours !== null ? [{ id, title, hours, month: publishedOn.slice(0, 7) }] : [],
  );
  if (entries.length === 0 && agreedHours === null) return null;
  if (isShared) {
    return (
      <p>
        <a href={`/projects/${project.id}`}>{t.hours.signIn}</a>
      </p>
    );
  }
  const numbers = new Intl.NumberFormat(t.locale, { maximumFractionDigits: 2 });
  const months = new Intl.DateTimeFormat(t.locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const nameOf = (month: string) => months.format(new Date(`${month}-01T00:00:00Z`));

  const month = mainMonth(project, entries, today);
  const current = hoursMonthly ? entries.filter((entry) => entry.month === month) : entries;
  // The newest update is first, so the newest month is too.
  const earlier = hoursMonthly
    ? Map.groupBy(
        entries.filter((entry) => entry.month !== month),
        (entry) => entry.month,
      )
    : new Map<string, Entry[]>();

  const used = numbers.format(sum(current));
  const text =
    agreedHours === null ? t.hours.soFar(used) : t.hours.used(used, numbers.format(agreedHours));
  const line = hoursMonthly ? `${nameOf(month)}: ${text}` : text;
  if (entries.length === 0) return <p class="hours">{line}</p>;

  const list = (shown: Entry[]) => (
    <ul class="rows">
      {shown.map(({ id, title, hours }) => (
        <li class="row">
          <a href={`#update-${id}`} dir="auto">
            {title}
          </a>
          <span class="row-end">{t.hours.short(numbers.format(hours))}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <details class="hours">
      <summary>{line}</summary>
      {current.length > 0 && list(current)}
      {/* Without the agreed number, because it can have been another one at that time. */}
      {[...earlier].map(([name, shown]) => (
        <details class="hours">
          <summary>{`${nameOf(name)}: ${t.hours.count(numbers.format(sum(shown)))}`}</summary>
          {list(shown)}
        </details>
      ))}
    </details>
  );
};
