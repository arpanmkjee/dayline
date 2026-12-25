import type { Child } from 'hono/jsx';
import {
  dateOfDay,
  dayOfDate,
  daysTaken,
  describePosition,
  formatMonth,
  lastDateOfMonth,
  monthOf,
} from '../projects/days';
import type { Project } from '../projects/repository';
import { colorsAt, HILLS, progressOf, SKY_STOPS, STARS, starLight } from '../projects/sky';
import { Checkbox } from '../ui/field';

/** With more dots than this, nobody can see the single days. */
const MAX_DOTS = 60;

/** How many days one dot stands for, and the words that say so. */
const STEPS = [
  { days: 1, note: '' },
  { days: 7, note: 'One dot for each week' },
  { days: 28, note: 'One dot for each four weeks' },
  { days: 364, note: 'One dot for each year' },
];

export interface PictureFacts {
  /** Such as "Day 14", and "of 21" in smaller letters. */
  title: string;
  detail: string;
  /** What one dot stands for, when that is not one day. */
  note: string;
  dots: number;
  /** The dots before the lit one. All of them, when no dot is lit. */
  past: number;
  isTodayLit: boolean;
}

/**
 * A picture has no links to other months, so it always shows the full project.
 * Only a project that runs without an end date shows its present month.
 */
export function pictureFacts(
  project: Pick<Project, 'startDate' | 'dayCount' | 'finishedOn'>,
  today: string,
): PictureFacts {
  const { startDate, dayCount, finishedOn } = project;
  let first = 1;
  let last: number;
  let day = dayOfDate(startDate, today);
  let title = describePosition(project, today);
  let detail = '';
  if (finishedOn) {
    last = daysTaken(startDate, finishedOn);
    day = last + 1;
    title = 'Finished';
    detail = last === 1 ? 'in 1 day' : `in ${last} days`;
  } else if (dayCount !== null) {
    last = dayCount;
    if (day >= 1 && day <= dayCount) {
      title = `Day ${day}`;
      detail = `of ${dayCount}`;
    }
  } else {
    const date = day < 1 ? startDate : today;
    first = Math.max(1, dayOfDate(startDate, `${monthOf(date)}-01`));
    last = dayOfDate(startDate, lastDateOfMonth(date));
    if (day >= 1) title = formatMonth(monthOf(dateOfDay(startDate, day)));
  }
  const days = last - first + 1;
  const step = STEPS.find((option) => days / option.days <= MAX_DOTS) ?? STEPS[3];
  const { days: size, note } = step as (typeof STEPS)[number];
  const dots = Math.ceil(days / size);
  const isTodayLit = day >= first && day <= last;
  return {
    title,
    detail,
    note,
    dots,
    past: day > last ? dots : Math.max(0, Math.floor((day - first) / size)),
    isTodayLit,
  };
}

/** The colors of the sky at this point in a project, for the script that draws. */
export function pictureSky(progress: number) {
  const { sky, water, farHill, nearHill } = colorsAt(progress);
  return {
    progress,
    sky: sky.map((color, index) => [Number.parseFloat(SKY_STOPS[index] ?? '0') / 100, color]),
    water,
    hills: HILLS.map(({ path, isNear }) => [path, isNear ? nearHill : farHill]),
    stars: STARS,
    starLight: starLight(progress),
  };
}

interface PanelProps {
  drawing: object;
  /** What the picture says, for people who cannot see it. */
  label: string;
  children?: Child;
}

/** The picture, and the buttons that save and share it. The browser draws it. */
export const PicturePanel = ({ drawing, label, children }: PanelProps) => (
  <section
    class="card stack-small picture"
    aria-labelledby="picture"
    data-picture={JSON.stringify(drawing)}
    hidden
  >
    <h2 id="picture">Picture to share</h2>
    <canvas width="2400" height="1260" role="img" aria-label={label} />
    {children}
    <div class="actions">
      <button type="button" class="button" data-save>
        Save picture
      </button>
      <button type="button" class="button button-light" data-share hidden>
        Share
      </button>
    </div>
    <p class="small" aria-live="polite" data-picture-message />
    <script type="module" src="/picture.js" />
  </section>
);

interface PictureProps {
  project: Project;
  agencyName: string;
  today: string;
}

/**
 * For the agency: a picture to share. The browser draws it, so it costs the
 * server nothing. The names of the project and the customer are on it only
 * after the agency selects them.
 */
export const SharePicture = ({ project, agencyName, today }: PictureProps) => {
  const facts = pictureFacts(project, today);
  const drawing = {
    ...facts,
    agency: agencyName,
    project: project.name,
    customer: project.customer?.name ?? '',
    ...pictureSky(progressOf(project, today)),
  };
  const words = [facts.title, facts.detail].filter(Boolean).join(' ');
  return (
    <PicturePanel drawing={drawing} label={`The line of days, with the words "${words}"`}>
      <Checkbox label="Show the project name" name="showProject" checked={false} />
      {project.customer && (
        <Checkbox label="Show the customer name" name="showCustomer" checked={false} />
      )}
    </PicturePanel>
  );
};
