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

interface HoursProps {
  project: Project;
  updates: Update[];
  /** For a visitor with the public link, who must sign in to see the hours. */
  isShared: boolean;
}

/** One line with the hours of the published updates. A click shows them for each update. */
export const HoursUsed = ({ project, updates, isShared }: HoursProps) => {
  const t = useWords();
  if (!project.showHours) return null;
  const { agreedHours } = project;
  const entries = updates.flatMap(({ id, title, hours, publishedOn }) =>
    publishedOn && hours !== null ? [{ id, title, hours }] : [],
  );
  if (entries.length === 0 && agreedHours === null) return null;
  if (isShared) {
    return (
      <p>
        <a href={`/projects/${project.id}`}>{t.hours.signIn}</a>
      </p>
    );
  }
  const format = new Intl.NumberFormat(t.locale, { maximumFractionDigits: 2 });
  const used = entries.reduce((sum, { hours }) => sum + hours, 0);
  const line =
    agreedHours === null
      ? t.hours.soFar(format.format(used))
      : t.hours.used(format.format(used), format.format(agreedHours));
  if (entries.length === 0) return <p class="hours">{line}</p>;
  return (
    <details class="hours">
      <summary>{line}</summary>
      <ul class="rows">
        {entries.map(({ id, title, hours }) => (
          <li class="row">
            <a href={`#update-${id}`} dir="auto">
              {title}
            </a>
            <span class="row-end">{t.hours.short(format.format(hours))}</span>
          </li>
        ))}
      </ul>
    </details>
  );
};
