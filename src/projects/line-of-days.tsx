import { endSentence, lowerFirst, useWords } from '../i18n';
import type { Milestone } from '../plan/repository';
import { describeMilestone } from '../plan/views';
import type { Update } from '../updates/repository';
import { dateOfDay, dayOfDate, formatDate } from './days';
import { Water } from './sky';

interface LineProps {
  startDate: string;
  dayCount: number;
  today: string;
}

const days = ({ startDate, dayCount, today }: LineProps) => {
  const current = dayOfDate(startDate, today);
  return Array.from({ length: dayCount }, (_, index) => {
    const day = index + 1;
    const state = day === current ? 'today' : day < current ? 'past' : 'next';
    return { day, state };
  });
};

/** The small line on a project card. The card gives the position in words. */
export const MiniLine = (props: LineProps) => (
  <div class="mini-line" aria-hidden="true">
    {days(props).map(({ state }) => (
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
  /** The day that the person picked, if any. */
  picked: number | null;
  progress: number;
}

export const LineOfDays = (props: FullLineProps) => {
  const t = useWords();
  const { startDate, dayCount, today, milestones, updates } = props;
  const names = new Map<number, string[]>();
  const dates = new Map<number, string[]>();
  for (const milestone of milestones) {
    const { title } = milestone;
    const day = dayOfDate(startDate, milestone.date);
    if (day < 1 || day > dayCount) continue;
    names.set(day, [...(names.get(day) ?? []), title]);
    // The distance to a planned date is easy to see here, so only the result shows.
    const isOpen = milestone.status === 'planned' && milestone.date >= today;
    const text = isOpen ? title : `${title}: ${lowerFirst(describeMilestone(milestone, today, t))}`;
    dates.set(day, [...(dates.get(day) ?? []), text]);
  }
  const rows = placeMarks(
    [...names.keys()].sort((a, b) => a - b),
    dayCount,
    dayOfDate(startDate, today),
  );
  const describe = (day: number) => {
    const date = dateOfDay(startDate, day);
    const updateNames = updates
      .filter((update) => update.publishedOn === date)
      .toReversed()
      .map(({ title }) => `${t.days.update} ${title}`);
    const events = [...(dates.get(day) ?? []), ...updateNames];
    return {
      date: formatDate(date, t),
      updateNames,
      title: endSentence(
        `${date === today ? t.days.today : t.days.day(day)}${t.comma}${formatDate(date, t)}`,
      ),
      text: events.length > 0 ? endSentence(events.join('. ')) : t.days.nothing,
    };
  };
  const current = Math.min(Math.max(dayOfDate(startDate, today), 1), dayCount);
  const picked = props.picked ?? current;
  const detail = describe(picked);

  return (
    <section class="line-panel" id="line" aria-label={t.days.line}>
      <Water progress={props.progress} />
      <div class="wrap line">
        <ol class={`line-rows-${Math.max(0, ...[...rows.values()].map((row) => row + 1))}`}>
          {days(props).map(({ day, state }) => {
            const { title, text, date, updateNames } = describe(day);
            const row = rows.get(day);
            const edge = day === 1 ? 'first' : day === dayCount ? 'last' : 'middle';
            const dateNames = names.get(day)?.join(', ');
            // Screen readers hear one text, such as "Day 7 Tue, Jan 12 First demo"
            return (
              <li class={`line-day line-${state}`}>
                <a
                  href={`?day=${day}#line`}
                  aria-current={day === picked ? 'true' : undefined}
                  data-title={title}
                  data-text={text}
                >
                  <span class={state === 'today' ? 'line-now' : 'visually-hidden'}>
                    {state === 'today' ? t.days.today : t.days.day(day)}
                  </span>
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
      <div class="wrap">
        <p class="line-detail" aria-live="polite">
          <strong>{detail.title}</strong> <span>{detail.text}</span>
        </p>
      </div>
      <script type="module" src="/line.js" />
    </section>
  );
};
