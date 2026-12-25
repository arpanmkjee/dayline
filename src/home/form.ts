import { checkEmail, checkText, checkUrl, type Parsed, result } from '../lib/form';
import { MAX_DAYS } from '../projects/form';
import type { ProjectType } from '../types/types';
import type { HomePage, HomeProjectInput, Offer, Service, Step } from './repository';

/** The parts of the settings, in the order of the page. */
export const PARTS = [
  'about',
  'projects',
  'testimonials',
  'services',
  'offers',
  'experience',
  'contact',
] as const;
export type Part = (typeof PARTS)[number];
export const isPart = (value: unknown): value is Part => PARTS.some((part) => part === value);

export const MAX_ROWS = 8;
/** Empty rows below the filled ones, for new lines. */
const SPARE_ROWS = 2;
export const MAX_TITLE = 90;
export const MAX_TEXT = 300;
export const MAX_ABOUT = 800;
/** The features of a project have the same limit. */
const MAX_LINE = 90;
const MAX_LINES = 12;

export const linesOf = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const tooLong = (value: string, max: number) =>
  value.length > max ? `Use ${max} characters or fewer.` : undefined;

export const ABOUT_FIELDS = ['title', 'intro', 'about'] as const;
export type AboutField = (typeof ABOUT_FIELDS)[number];

export const parseAbout = (
  values: Record<AboutField, string>,
): Parsed<Pick<HomePage, AboutField>, AboutField> =>
  result(values, {
    title: checkText(values.title, 'a title', MAX_TITLE),
    intro: tooLong(values.intro, MAX_TEXT),
    about: tooLong(values.about, MAX_ABOUT),
  });

export const CONTACT_FIELDS = [
  'contact',
  'place',
  'spoken',
  'workFrom',
  'workTo',
  'links',
] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];

const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function parseContact(
  values: Record<ContactField, string>,
): Parsed<Pick<HomePage, ContactField>, ContactField> {
  const { contact, place, spoken, workFrom, workTo } = values;
  const links = linesOf(values.links);
  const hasHours = workFrom !== '' || workTo !== '';
  const isLink = /^https?:/i.test(contact);
  return result(
    { ...values, links: links.join('\n') },
    {
      contact: isLink ? checkUrl(contact) : checkEmail(contact),
      place: tooLong(place, 60),
      spoken: tooLong(spoken, 120),
      workFrom:
        hasHours && !isTime(workFrom) ? 'Enter both times, or leave both empty.' : undefined,
      workTo:
        hasHours && !(isTime(workTo) && workTo > workFrom)
          ? 'Enter a time after the first one.'
          : undefined,
      links:
        links.length > MAX_ROWS
          ? `Use ${MAX_ROWS} links or fewer.`
          : links.map(checkUrl).find(Boolean),
    },
  );
}

/** A form has fields such as "name-0" and "text-0". A row without any text is left out. */
function readRows<Key extends string>(form: FormData, keys: readonly Key[]) {
  const rows: Record<Key, string>[] = [];
  for (let index = 0; index < MAX_ROWS; index++) {
    const row = Object.fromEntries(
      keys.map((key) => {
        const value = form.get(`${key}-${index}`);
        return [key, typeof value === 'string' ? value.trim() : ''];
      }),
    ) as Record<Key, string>;
    if (keys.some((key) => row[key])) rows.push(row);
  }
  return rows;
}

export const readServices = (form: FormData): Service[] => readRows(form, ['name', 'text']);
export const readSteps = (form: FormData): Step[] => readRows(form, ['year', 'name', 'text']);

export const checkServices = (services: Service[], tools: string): string | undefined =>
  services.some(({ name }) => !name)
    ? 'Enter a name for each service.'
    : services.some(({ name, text }) => name.length > MAX_TITLE || text.length > MAX_TEXT)
      ? `Use ${MAX_TITLE} characters or fewer for a name, and ${MAX_TEXT} for a sentence.`
      : tooLong(tools, MAX_TEXT);

export const checkSteps = (steps: Step[]): string | undefined =>
  steps.some(({ year, name }) => !year || !name)
    ? 'Enter a year and what you did for each step.'
    : steps.some(
          ({ year, name, text }) => year.length > 20 || name.length > 90 || text.length > 300,
        )
      ? 'Use 20 characters or fewer for a year, 90 for what you did, and 300 for a sentence.'
      : undefined;

/** The filled rows, and some empty ones. */
export const withSpareRows = <Row>(rows: Row[], empty: Row): Row[] => [
  ...rows,
  ...Array<Row>(Math.min(SPARE_ROWS, MAX_ROWS - rows.length)).fill(empty),
];

export const PROJECT_FIELDS = [
  'title',
  'text',
  'year',
  'shown',
  'first',
  'showClient',
  'noPicture',
] as const;
export type HomeProjectField = (typeof PROJECT_FIELDS)[number];
export type HomeProjectValues = Record<HomeProjectField, string>;

export const parseHomeProject = (
  values: HomeProjectValues,
): Parsed<HomeProjectInput, HomeProjectField> =>
  result(
    {
      title: values.title,
      text: values.text,
      year: values.year,
      isShown: values.shown === 'on',
      isFirst: values.first === 'on',
      showClient: values.showClient === 'on',
    },
    {
      title: checkText(values.title, 'a title for visitors', MAX_TITLE),
      text: checkText(values.text, 'one or two sentences', MAX_TEXT),
      year: tooLong(values.year, 20),
    },
  );

export const OFFER_FIELDS = ['name', 'included', 'days', 'price', 'type', 'shown'] as const;
export type OfferField = (typeof OFFER_FIELDS)[number];
export type OfferValues = Record<OfferField, string>;

export function parseOffer(
  values: OfferValues,
  types: ProjectType[],
): Parsed<Omit<Offer, 'id'>, OfferField> {
  const included = linesOf(values.included);
  const dayCount = /^\d{1,3}$/.test(values.days) ? Number(values.days) : 0;
  return result(
    {
      name: values.name,
      included,
      dayCount: values.days ? dayCount : null,
      price: values.price,
      typeId: values.type,
      isShown: values.shown === 'on',
    },
    {
      name: checkText(values.name, 'a name for the offer', MAX_TITLE),
      included:
        included.length === 0
          ? 'Enter what is included, one on each line.'
          : included.length > MAX_LINES || included.some((line) => line.length > MAX_LINE)
            ? `Use ${MAX_LINES} lines or fewer, and ${MAX_LINE} characters or fewer for each.`
            : undefined,
      days:
        !values.days || (dayCount >= 1 && dayCount <= MAX_DAYS)
          ? undefined
          : `Enter a number of days from 1 to ${MAX_DAYS}, or leave this empty.`,
      price: tooLong(values.price, 40),
      type: types.some(({ id }) => id === values.type) ? undefined : 'Choose from the list.',
    },
  );
}
