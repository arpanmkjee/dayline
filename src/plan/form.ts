import { checkText, type Parsed, result } from '../lib/form';
import { isDate } from '../projects/days';
import {
  FEATURE_STATUSES,
  type Feature,
  type FeatureChange,
  LINK_KINDS,
  type Link,
  MILESTONE_KINDS,
  MILESTONE_STATUSES,
  type MilestoneInput,
  type MilestoneStatus,
  PAYMENT_KINDS,
  PAYMENT_STATUSES,
  type PaymentInput,
  type PaymentStatus,
  type PhaseInput,
} from './repository';

const MAX_TITLE = 90;
const MAX_URL = 2000;
export const MAX_AMOUNT = 30;

const isKeyOf = <Key extends string>(options: Record<Key, string>, value: string): value is Key =>
  Object.hasOwn(options, value);

export function parseFeature(values: {
  title: string;
  phase: string;
}): Parsed<Omit<Feature, 'id'>, 'title'> {
  const title = checkText(values.title, 'a feature', MAX_TITLE);
  return result(
    { title: values.title, status: 'planned', phaseId: values.phase || null },
    { title },
  );
}

/** In the list of features, this text before the id of a phase moves a feature there. */
export const MOVE_TO = 'phase:';

/** Reads the fields named "status-<id>". Anything else in the form is ignored. */
export function parseFeatureChanges(form: FormData): Map<string, FeatureChange> {
  const changes = new Map<string, FeatureChange>();
  for (const [name, value] of form) {
    if (!name.startsWith('status-') || typeof value !== 'string') continue;
    const id = name.slice('status-'.length);
    if (value.startsWith(MOVE_TO)) {
      changes.set(id, { phaseId: value.slice(MOVE_TO.length) || null });
    } else if (value === 'remove' || isKeyOf(FEATURE_STATUSES, value)) {
      changes.set(id, value);
    }
  }
  return changes;
}

export const parsePhase = (values: {
  title: string;
  date: string;
}): Parsed<PhaseInput, 'title' | 'date'> =>
  result(
    { title: values.title, endsOn: values.date || null },
    {
      title: checkText(values.title, 'a name for the phase', MAX_TITLE),
      date: !values.date || isDate(values.date) ? undefined : 'Enter a date, or leave this empty.',
    },
  );

export function parseMilestone(values: {
  title: string;
  kind: string;
  date: string;
}): Parsed<MilestoneInput, 'title' | 'kind' | 'date'> {
  const kind = isKeyOf(MILESTONE_KINDS, values.kind) ? values.kind : undefined;
  return result(
    { title: values.title, kind: kind ?? 'key_date', date: values.date },
    {
      title: checkText(values.title, 'a name for the date', MAX_TITLE),
      kind: kind ? undefined : 'Choose a kind from the list.',
      date: isDate(values.date) ? undefined : 'Enter a date.',
    },
  );
}

export const parseMilestoneStatus = (value: string): MilestoneStatus | null =>
  isKeyOf(MILESTONE_STATUSES, value) ? value : null;

export const parseMove = (values: { date: string }): Parsed<string, 'date'> =>
  result(values.date, { date: isDate(values.date) ? undefined : 'Enter the new date.' });

/** Only https, so a link can never run a script or open an unsafe page. */
function checkUrl(value: string): string | undefined {
  if (value.length > MAX_URL || !URL.canParse(value) || new URL(value).protocol !== 'https:') {
    return 'Enter a full link that starts with https://.';
  }
}

export function parseLink(values: {
  title: string;
  kind: string;
  url: string;
}): Parsed<Omit<Link, 'id'>, 'title' | 'kind' | 'url'> {
  const kind = isKeyOf(LINK_KINDS, values.kind) ? values.kind : undefined;
  const url = checkUrl(values.url);
  return result(
    { title: values.title, kind: kind ?? 'document', url: url ? '' : new URL(values.url).href },
    {
      title: checkText(values.title, 'a name for the link', MAX_TITLE),
      kind: kind ? undefined : 'Choose a kind from the list.',
      url,
    },
  );
}

export const parsePaymentStatus = (value: string): PaymentStatus | null =>
  isKeyOf(PAYMENT_STATUSES, value) ? value : null;

/** Parts need a name, so that the customer can tell them apart. */
export function parsePayment(values: {
  kind: string;
  label: string;
  amount: string;
  url: string;
}): Parsed<PaymentInput, 'kind' | 'label' | 'amount' | 'url'> {
  const kind = isKeyOf(PAYMENT_KINDS, values.kind) ? values.kind : undefined;
  const url = checkUrl(values.url);
  const isNamed = values.label !== '' || kind === 'part';
  return result(
    {
      kind: kind ?? 'full',
      label: values.label,
      amount: values.amount,
      url: url ? '' : new URL(values.url).href,
    },
    {
      kind: kind ? undefined : 'Choose from the list.',
      label: isNamed ? checkText(values.label, 'a name for this part', MAX_TITLE) : undefined,
      amount: values.amount ? checkText(values.amount, 'an amount', MAX_AMOUNT) : undefined,
      url,
    },
  );
}
