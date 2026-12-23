import { dateOfDay, dayOfDate, formatDate } from './days';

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

export const LineOfDays = (props: LineProps) => (
  // Long projects scroll sideways, so the keyboard needs to reach the line.
  <section class="line" aria-label="Line of days" tabindex={0}>
    <ol>
      {days(props).map(({ day, state }) => {
        const date = formatDate(dateOfDay(props.startDate, day));
        const isEnd = day === 1 || day === props.dayCount;
        return (
          <li
            class={`line-day line-${state}`}
            title={date}
            aria-current={state === 'today' ? 'date' : undefined}
          >
            <span class="line-number">{state === 'today' ? 'Today' : day}</span>
            <span class="line-dot" aria-hidden="true" />
            <span class={isEnd || state === 'today' ? 'line-date' : 'visually-hidden'}>{date}</span>
          </li>
        );
      })}
    </ol>
    <script type="module" src="/line.js" />
  </section>
);
