import { checkText } from '../lib/form';
import type { ProjectValues } from '../projects/form';
import type { Project } from '../projects/repository';

/** The settings that a type fills in. The customer, the words and the links are different each time. */
export type TypeSettings = Pick<
  Project,
  | 'dayCount'
  | 'emailText'
  | 'remindAfter'
  | 'showHours'
  | 'agreedHours'
  | 'hoursMonthly'
  | 'showProblems'
>;

export interface ProjectType {
  /** A short word for a type of Dayline, and a random id for a type of the agency. */
  id: string;
  name: string;
  settings: TypeSettings;
  /** What the settings do not say. */
  about?: string;
}

const SPRINT: TypeSettings = {
  dayCount: 21,
  emailText: false,
  remindAfter: 3,
  showHours: false,
  agreedHours: null,
  hoursMonthly: false,
  showProblems: false,
};

export const DEFAULT_TYPE: ProjectType = {
  id: 'fixed',
  name: 'Fixed price',
  settings: SPRINT,
  about: 'For an agreed scope and price.',
};

export const DAYLINE_TYPES: ProjectType[] = [
  DEFAULT_TYPE,
  { id: 'hourly', name: 'Hourly', settings: { ...SPRINT, showHours: true } },
  {
    id: 'support',
    name: 'Monthly support',
    settings: {
      ...SPRINT,
      dayCount: null,
      showHours: true,
      hoursMonthly: true,
      showProblems: true,
    },
  },
  {
    id: 'long',
    name: 'Long project',
    settings: { ...SPRINT, dayCount: 120 },
    about: 'Add phases on its page, and your customer sees them as a roadmap.',
  },
];

export function describeType({ settings, about }: ProjectType): string {
  const { dayCount, showHours, agreedHours, hoursMonthly, showProblems } = settings;
  const hours = agreedHours === null ? 'the hours' : `the hours, ${agreedHours} agreed,`;
  return [
    dayCount === null ? 'No end date.' : dayCount === 1 ? '1 day.' : `${dayCount} days.`,
    about,
    showHours && `Shows ${hours} for ${hoursMonthly ? 'each month' : 'the full project'}.`,
    showProblems && 'Your customer can report problems.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** The values of the form for a new project of this type. */
export const valuesOfType = ({ settings }: ProjectType, today: string): ProjectValues => ({
  name: '',
  summary: '',
  start: today,
  customer: '',
  repository: '',
  linear: '',
  ...settingValues(settings),
});

export const settingValues = (settings: TypeSettings) => ({
  days: String(settings.dayCount ?? ''),
  emailText: settings.emailText ? 'on' : '',
  remind: String(settings.remindAfter),
  showHours: settings.showHours ? 'on' : '',
  agreedHours: String(settings.agreedHours ?? ''),
  hoursPeriod: settings.hoursMonthly ? 'month' : 'project',
  showProblems: settings.showProblems ? 'on' : '',
});

export const MAX_TYPE_NAME = 40;

/** A type of the agency cannot take the name of a type of Dayline. */
export const checkTypeName = (name: string): string | undefined =>
  DAYLINE_TYPES.some((type) => type.name.toLowerCase() === name.toLowerCase())
    ? 'Dayline has a type with this name. Choose another name.'
    : checkText(name, 'a name for the type', MAX_TYPE_NAME);
