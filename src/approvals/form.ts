import { checkText, type Parsed, result } from '../lib/form';
import type { ApprovalInput } from './repository';

export const APPROVAL_FIELDS = ['title', 'details'] as const;
export const MAX_DETAILS = 2000;

export const parseApproval = (
  values: Record<(typeof APPROVAL_FIELDS)[number], string>,
): Parsed<ApprovalInput, 'title' | 'details'> =>
  result(values, {
    title: checkText(values.title, 'what your customer approves', 90),
    details: values.details ? checkText(values.details, 'the details', MAX_DETAILS) : undefined,
  });
