import { checkText, type Parsed, result } from '../lib/form';
import { isDate } from './days';
import type { ProjectInput } from './repository';

export const PROJECT_FIELDS = ['name', 'summary', 'start', 'days'] as const;
export const MAX_DAYS = 60;

export type ProjectField = (typeof PROJECT_FIELDS)[number] | 'customer';
export type ProjectValues = Record<ProjectField, string>;

export function parseProject(values: ProjectValues): Parsed<ProjectInput, ProjectField> {
  const dayCount = /^\d{1,2}$/.test(values.days) ? Number(values.days) : 0;
  return result(
    { name: values.name, summary: values.summary, startDate: values.start, dayCount },
    {
      name: checkText(values.name, 'a project name', 90),
      summary: checkText(values.summary, 'a short summary', 300),
      start: isDate(values.start) ? undefined : 'Enter the first day of the project.',
      days:
        dayCount >= 1 && dayCount <= MAX_DAYS
          ? undefined
          : `Enter a number of days from 1 to ${MAX_DAYS}.`,
    },
  );
}
