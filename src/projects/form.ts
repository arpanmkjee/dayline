import type { CustomerName } from '../customers/repository';
import { checkText, type Parsed, result } from '../lib/form';
import { parseLinearProject } from '../linear/client';
import { checkHours, parseHours } from '../updates/hours';
import { isDate } from './days';
import type { ProjectInput } from './repository';

export const PROJECT_FIELDS = [
  'name',
  'summary',
  'start',
  'days',
  'customer',
  'emailText',
  'remind',
  'repository',
  'linear',
  'showHours',
  'agreedHours',
  'hoursPeriod',
  'showProblems',
] as const;
/** The offer that filled in the form. Its lines become features. */
export const OFFER_FIELD = 'offer';
export const MAX_DAYS = 730;

/** Days without an update before the agency gets a reminder. */
export const REMINDERS = {
  0: 'Never',
  1: 'After 1 day',
  2: 'After 2 days',
  3: 'After 3 days',
  5: 'After 5 days',
  7: 'After 7 days',
} as const;

/** What the hours are counted for. */
export const HOURS_PERIODS = { project: 'The full project', month: 'Each month' } as const;

export type ProjectField = (typeof PROJECT_FIELDS)[number];
export type ProjectValues = Record<ProjectField, string>;

/** Takes "owner/name" or the address of the repository. Null when it is neither. */
export function parseRepository(value: string): string | null {
  const name = value
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/(\.git)?\/?$/, '');
  return /^[A-Za-z0-9-]{1,39}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/.test(name) ? name : null;
}

export function parseProject(
  values: ProjectValues,
  customers: CustomerName[],
): Parsed<{ project: ProjectInput; customerId: string | null }, ProjectField> {
  const dayCount = /^\d{1,3}$/.test(values.days) ? Number(values.days) : 0;
  return result(
    {
      project: {
        name: values.name,
        summary: values.summary,
        startDate: values.start,
        dayCount: values.days ? dayCount : null,
        emailText: values.emailText === 'on',
        remindAfter: Number(values.remind),
        repository: parseRepository(values.repository),
        linearProject: parseLinearProject(values.linear),
        showHours: values.showHours === 'on',
        agreedHours: parseHours(values.agreedHours),
        hoursMonthly: values.hoursPeriod === 'month',
        showProblems: values.showProblems === 'on',
      },
      customerId: values.customer || null,
    },
    {
      name: checkText(values.name, 'a project name', 90),
      summary: checkText(values.summary, 'a short summary', 300),
      start: isDate(values.start) ? undefined : 'Enter the first day of the project.',
      days:
        !values.days || (dayCount >= 1 && dayCount <= MAX_DAYS)
          ? undefined
          : `Enter a number of days from 1 to ${MAX_DAYS}, or leave this empty.`,
      remind: Object.hasOwn(REMINDERS, values.remind) ? undefined : 'Choose from the list.',
      repository:
        !values.repository || parseRepository(values.repository)
          ? undefined
          : 'Enter it like this: owner/name.',
      linear:
        !values.linear || parseLinearProject(values.linear)
          ? undefined
          : 'Copy the address of the project page in Linear.',
      // The field is hidden while the switch is off, so nobody could see its error.
      agreedHours: values.showHours === 'on' ? checkHours(values.agreedHours) : undefined,
      customer:
        !values.customer || customers.some(({ id }) => id === values.customer)
          ? undefined
          : 'Choose a customer from the list.',
    },
  );
}
