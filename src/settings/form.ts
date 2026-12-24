import { isLanguage, type Language } from '../i18n';

/** Null when the form was changed by hand. Its fields have no wrong choice. */
export const parseSettings = (values: {
  language: string;
  emails: string;
}): { language: Language; weekly: boolean } | null =>
  isLanguage(values.language) && ['each', 'weekly'].includes(values.emails)
    ? { language: values.language, weekly: values.emails === 'weekly' }
    : null;
