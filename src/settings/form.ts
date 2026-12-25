import type { Context } from 'hono';
import { isLanguage, type Language } from '../i18n';
import { readFields } from '../lib/form';
import { EMAIL_EVENTS, type EmailChoice } from './emails';

export interface SettingsInput {
  language: Language;
  emails: EmailChoice;
}

/** Null when the form was changed by hand. Its fields have no wrong choice. */
export async function readSettingsForm(c: Context): Promise<SettingsInput | null> {
  const { language, ...events } = await readFields(c, ['language', ...EMAIL_EVENTS]);
  if (!isLanguage(language)) return null;
  const emails = Object.fromEntries(EMAIL_EVENTS.map((event) => [event, events[event] === 'on']));
  return { language, emails: emails as EmailChoice };
}
