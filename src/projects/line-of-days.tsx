import { endSentence, lowerFirst, useWords } from '../i18n';
import type { Milestone } from '../plan/repository';
import { describeMilestone } from '../plan/views';
import type { Update } from '../updates/repository';
import { dateOfDay, dayOfDate, formatDate, formatMonth, monthName } from './days';
import { type LineProject, type LineView, viewLine } from './line-view';
import { Water } from './sky';

interface LineProps {
  project: LineProject;
  today: string;
}

const listDays = ({ startDate }: LineProject, { first, last }: LineView, today: string) => {
  const current = dayOfDate(startDate, today);
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const day = first + index;
    const state = day === current ? 'today' : day < current ? 'past' : 'next';
    return { day, state };
  });
};

/** The small line on a project card. The card gives the position in words. */
export const MiniLine = ({ project, today }: LineProps) => (
  <div class="mini-line" aria-hidden="true">
    {listDays(project, viewLine(project, today), today).map(({ state }) => (
      <span class={`dot dot-${state}`} />
    ))}
  </div>
);

const MAX_ROWS = 3;

/**
 * Puts the name of each marked day in the first row where it has space, so that
 * names of close days do not cover each other or the word "Today". The names
 * show only on screens where the widest one takes 13% of the line.
 * The first and the last day grow inwards. Days that fit in no row get no name
 * on the line, but their name still shows when the day is picked.
 */
export function placeMarks(
  markedDays: number[],
  dayCount: number,
  today?: number,
): Map<number, number> {
  const width = dayCount * 0.13;
  const todayHalf = dayCount * 0.026;
  const rowEnds: number[] = [];
  const rows = new Map<number, number>();
  for (const day of markedDays) {
    const start = day === 1 ? 1 : day === dayCount ? day - width : day - width / 2;
    const end = start + width;
    const hitsToday = today !== undefined && start < today + todayHalf && end > today - todayHalf;
    for (let row = hitsToday ? 1 : 0; row < MAX_ROWS; row++) {
      if ((rowEnds[row] ?? 0) > start) continue;
      rowEnds[row] = end;
      rows.set(day, row);
      break;
    }
  }
  return rows;
}

interface FullLineProps extends LineProps {
  milestones: Milestone[];
  updates: Update[];
  view: LineView;
  /** Somebody picked a day, so its text shows. */
  isPicked: boolean;
  progress: number;
}

/** For a long project: the month on the line, between links to the months around it. */
const Months = ({ project, months }: { project: LineProject; months: LineView['months'] }) => {
  const t = useWords();
  if (!months) return null;
  const { shown, previous, next } = months;
  const nameOf = (day: number) => monthName(dateOfDay(project.startDate, day), t);
  return (
    <nav class="wrap line-months" aria-label={t.days.months}>
      {previous !== null && (
        <a href={`?day=${previous}#line`} class="line-month-previous">
          <span aria-hidden="true">‹ </span>
          {nameOf(previous)}
        </a>
      )}
      <strong>{formatMonth(shown, t)}</strong>
      {next !== null && (
        <a href={`?day=${next}#line`} class="line-month-next">
          {nameOf(next)}
          <span aria-hidden="true"> ›</span>
        </a>
      )}
    </nav>
  );
};

export const LineOfDays = (props: FullLineProps) => {
  const t = useWords();
  const { project, view, today, milestones, updates } = props;
  const { startDate, dayCount } = project;
  const { first, last } = view;
  /** The place of a day on the line, from 1. */
  const placeOf = (day: number) => day - first + 1;
  const names = new Map<number, string[]>();
  const dates = new Map<number, string[]>();
  for (const milestone of milestones) {
    const { title } = milestone;
    const day = dayOfDate(startDate, milestone.date);
    if (day < first || day > last) continue;
    names.set(day, [...(names.get(day) ?? []), title]);
    // The distance to a planned date is easy to see here, so only the result shows.
    const isOpen = milestone.status === 'planned' && milestone.date >= today;
    const text = isOpen ? title : `${title}: ${lowerFirst(describeMilestone(milestone, today, t))}`;
    dates.set(day, [...(dates.get(day) ?? []), text]);
  }
  const rows = placeMarks(
    [...names.keys()].map(placeOf).sort((a, b) => a - b),
    placeOf(last),
    placeOf(dayOfDate(startDate, today)),
  );
  const describe = (day: number) => {
    const date = dateOfDay(startDate, day);
    const updateNames = updates
      .filter((update) => update.publishedOn === date)
      .toReversed()
      .map(({ title }) => `${t.days.update} ${title}`);
    const events = [...(dates.get(day) ?? []), ...updateNames];
    // Without an end date, nobody counts the days.
    const name = date === today ? t.days.today : dayCount !== null && t.days.day(day);
    const dateText = formatDate(date, t, today);
    return {
      name,
      date: dateText,
      updateNames,
      title: endSentence(name ? `${name}${t.comma}${dateText}` : dateText),
      text: events.length > 0 ? endSentence(events.join('. ')) : t.days.nothing,
    };
  };
  const detail = describe(view.picked);

  return (
    <section class="line-panel" id="line" aria-label={t.days.line}>
      <Water progress={props.progress} />
      <div class="wrap line">
        <ol class={`line-rows-${Math.max(0, ...[...rows.values()].map((row) => row + 1))}`}>
          {listDays(project, view, today).map(({ day, state }) => {
            const { name, title, text, date, updateNames } = describe(day);
            const row = rows.get(placeOf(day));
            const edge = day === first ? 'first' : day === last ? 'last' : 'middle';
            const dateNames = names.get(day)?.join(', ');
            // Screen readers hear one text, such as "Day 7 Tue, Jan 12 First demo"
            return (
              <li class={`line-day line-${state}`}>
                <a
                  href={`?day=${day}#line`}
                  aria-current={day === view.picked ? 'true' : undefined}
                  data-title={title}
                  data-text={text}
                >
                  {name && (
                    <span class={state === 'today' ? 'line-now' : 'visually-hidden'}>{name}</span>
                  )}
                  <span class="visually-hidden">{date}</span>
                  <span class="line-dot" />
                  {dateNames && (
                    <span
                      class={
                        row === undefined
                          ? 'visually-hidden'
                          : `line-mark line-mark-${edge} line-mark-row-${row}`
                      }
                    >
                      {dateNames}
                    </span>
                  )}
                  {updateNames.length > 0 && (
                    <span class="visually-hidden">{updateNames.join('. ')}</span>
                  )}
                </a>
              </li>
            );
          })}
        </ol>
      </div>
      <div class="wrap" aria-live="polite">
        <p class="line-detail" hidden={!props.isPicked}>
          <strong>{detail.title}</strong> <span>{detail.text}</span>
        </p>
      </div>
      <Months project={project} months={view.months} />
      <script type="module" src="/line.js" />
    </section>
  );
};
