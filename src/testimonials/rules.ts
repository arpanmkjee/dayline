/** How the agency may use the words: with name and company, with the first name, or not at all. */
export const PERMISSIONS = ['full', 'first', 'private'] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const isPermission = (value: string): value is Permission =>
  (PERMISSIONS as readonly string[]).includes(value);

export const MAX_WORDS = 500;

/** Without a title such as "Dr.". */
export function firstNameOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.find((part) => !part.endsWith('.')) ?? parts[0] ?? '';
}

/** The name in public. Never use another one outside the pages of the owner. */
export const publicName = (
  { personName, company }: { personName: string; company: string },
  permission: Exclude<Permission, 'private'>,
) =>
  permission === 'full'
    ? { person: personName, company }
    : { person: firstNameOf(personName), company: '' };

const isArabic = (text: string) => /^[^\p{L}]*\p{Script=Arabic}/u.test(text);

export const quoted = (text: string) => (isArabic(text) ? `«${text}»` : `“${text}”`);

const wordsIn = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** True when the text only leaves words out, and has no new word and no new order. */
export function isShortened(short: string, original: string): boolean {
  const rest = wordsIn(original);
  const kept = wordsIn(short);
  if (kept.length === 0 || kept.length >= rest.length) return false;
  let from = 0;
  return kept.every((word) => {
    const at = rest.indexOf(word, from);
    from = at + 1;
    return at !== -1;
  });
}
