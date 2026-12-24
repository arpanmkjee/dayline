import type { CustomerName } from '../customers/repository';
import { checkText, type Parsed, result } from '../lib/form';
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
] as const;
export const MAX_DAYS = 60;

/** Days without an update before the agency gets a reminder. */
export const REMINDERS = {
  0: 'Never',
  1: 'After 1 day',
  2: 'After 2 days',
  3: 'After 3 days',
  5: 'After 5 days',
  7: 'After 7 days',
} as const;

export type ProjectField = (typeof PROJECT_FIELDS)[number];
export type ProjectValues = Record<ProjectField, string>;

export function parseProject(
  values: ProjectValues,
  customers: CustomerName[],
): Parsed<{ project: ProjectInput; customerId: string | null }, ProjectField> {
  const dayCount = /^\d{1,2}$/.test(values.days) ? Number(values.days) : 0;
  return result(
    {
      project: {
        name: values.name,
        summary: values.summary,
        startDate: values.start,
        dayCount,
        emailText: values.emailText === 'on',
        remindAfter: Number(values.remind),
      },
      customerId: values.customer || null,
    },
    {
      name: checkText(values.name, 'a project name', 90),
      summary: checkText(values.summary, 'a short summary', 300),
      start: isDate(values.start) ? undefined : 'Enter the first day of the project.',
      days:
        dayCount >= 1 && dayCount <= MAX_DAYS
          ? undefined
          : `Enter a number of days from 1 to ${MAX_DAYS}.`,
      remind: Object.hasOwn(REMINDERS, values.remind) ? undefined : 'Choose from the list.',
      customer:
        !values.customer || customers.some(({ id }) => id === values.customer)
          ? undefined
          : 'Choose a customer from the list.',
    },
  );
}
