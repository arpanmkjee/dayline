import { checkText, type Parsed, result } from '../lib/form';
import { isDate } from '../projects/days';
import type { RequestInput } from './repository';

export const REQUEST_FIELDS = ['title', 'neededBy'] as const;

export const parseRequest = (
  values: Record<(typeof REQUEST_FIELDS)[number], string>,
): Parsed<RequestInput, 'title' | 'neededBy'> =>
  result(
    { title: values.title, neededBy: values.neededBy || null },
    {
      title: checkText(values.title, 'what you need', 90),
      neededBy: !values.neededBy || isDate(values.neededBy) ? undefined : 'Enter a date.',
    },
  );
