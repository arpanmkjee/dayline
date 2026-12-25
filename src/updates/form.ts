import { checkText, type Parsed, result } from '../lib/form';
import { checkMessage } from '../messages/form';
import { checkHours, parseHours } from './hours';
import type { UpdateInput } from './repository';

export const UPDATE_FIELDS = ['title', 'body', 'hours'] as const;
export const MAX_TITLE = 90;
export const MAX_BODY = 4000;
export const MAX_COMMENT = 2000;

export type UpdateField = (typeof UPDATE_FIELDS)[number];
export type UpdateValues = Record<UpdateField, string>;

export const parseUpdate = (
  values: UpdateValues,
  images: unknown[],
): Parsed<Required<UpdateInput>, UpdateField> =>
  result(
    { title: values.title, body: values.body, hours: parseHours(values.hours) },
    {
      title: checkText(values.title, 'a title', MAX_TITLE),
      body: checkMessage(values.body, images, 'a few sentences', MAX_BODY),
      hours: checkHours(values.hours),
    },
  );
