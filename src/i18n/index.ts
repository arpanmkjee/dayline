import type { Context } from 'hono';
import { createContext, useContext } from 'hono/jsx';
import type { AppEnv } from '../env';
import { ar } from './ar';
import { de } from './de';
import { en, type Words } from './en';

export type { Words } from './en';
export { en } from './en';

const WORDS = { en, de, ar } satisfies Record<string, Words>;

export type Language = keyof typeof WORDS;

/** Each language by its own name, so that people find theirs on any page. */
export const LANGUAGES: Record<Language, string> = {
  en: 'English',
  de: 'Deutsch',
  ar: 'العربية',
};

export const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && Object.hasOwn(WORDS, value);

export const directionOf = (language: Language) => (language === 'ar' ? 'rtl' : 'ltr');

/** Without a known language, everything is in English. */
export const wordsFor = (language: string | null | undefined): Words =>
  isLanguage(language) ? WORDS[language] : en;

/** The first language of the browser that Dayline has. */
export function pickLanguage(header: string | undefined): Language {
  const wanted = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...options] = part.trim().toLowerCase().split(';');
      const weight = options.find((option) => option.trim().startsWith('q='));
      return {
        language: tag.split('-')[0],
        weight: weight ? Number(weight.trim().slice(2)) || 0 : 1,
      };
    })
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight);
  return wanted.map(({ language }) => language).find(isLanguage) ?? 'en';
}

/**
 * For a text that moves into a sentence, such as "Late". Only the first letter
 * changes, because German nouns keep their large letter: "in 3 Tagen".
 */
export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Ends a sentence. A short German date already ends with a period: "19. Jan." */
export const endSentence = (text: string) => (text.endsWith('.') ? text : `${text}.`);

/** The language of the signed-in person, or of the browser when nobody is signed in. */
export const languageOf = (c: Context<AppEnv>): Language =>
  c.var.viewer?.language ?? pickLanguage(c.req.header('Accept-Language'));

/** The language of the page that is rendered now. `Document` sets it. */
export const LanguageContext = createContext<Language>('en');

export const useWords = (): Words => wordsFor(useContext(LanguageContext));
