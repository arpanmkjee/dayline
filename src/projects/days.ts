import { en, type Words } from '../i18n';

const DAY = 86_400_000;

const parse = (date: string) => Date.parse(`${date}T00:00:00Z`);
const format = (time: number) => new Date(time).toISOString().slice(0, 10);

/** True for a real calendar day written as YYYY-MM-DD. */
export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = parse(value);
  return !Number.isNaN(time) && format(time) === value;
}

/** Today's date at the agency, whatever the time zone of the server. */
export function todayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** The hour of the day at the agency, from 0 to 23. */
export const hourIn = (timeZone: string, now: Date) =>
  Number(
    new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now),
  );

/** The day of the week, from 0 for Sunday to 6. */
export const weekdayOf = (date: string) => new Date(parse(date)).getUTCDay();

/** The date of a project day. Day 1 is the start date. */
export const dateOfDay = (startDate: string, day: number) =>
  format(parse(startDate) + (day - 1) * DAY);

/** The project day of a date. It is below 1 before the start. */
export const dayOfDate = (startDate: string, date: string) =>
  Math.round((parse(date) - parse(startDate)) / DAY) + 1;

export const formatDate = (date: string, { locale }: Pick<Words, 'locale'> = en) =>
  new Date(parse(date)).toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

interface Schedule {
  startDate: string;
  dayCount: number;
  finishedOn: string | null;
}

/** Only the agency can finish a project. After the last day, the count goes on. */
export function describePosition(schedule: Schedule, today: string, t: Words = en): string {
  const { startDate, dayCount, finishedOn } = schedule;
  if (finishedOn) return t.days.finished(formatDate(finishedOn, t));
  const day = dayOfDate(startDate, today);
  if (day < 1) return t.days.starts(formatDate(startDate, t));
  return day > dayCount ? t.days.overtime(day, dayCount) : t.days.position(day, dayCount);
}
