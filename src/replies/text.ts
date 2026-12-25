import type { Email } from 'postal-mime';
import { MARKER } from './address';

/** Direction marks that mail programs add to Arabic lines. They hide the start of a line. */
const HIDDEN = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** For the few programs that send no plain text. The result is text and never HTML. */
export const htmlToText = (html: string) =>
  html
    .replace(/<!--[\s\S]*?(-->|$)/g, '')
    .replace(/<(style|script|head|title)\b[\s\S]*?(<\/\1\s*>|$)/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/<blockquote\b/gi, '\n> $&')
    .replace(/<br\b[^>]*(>|$)/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])\s*>/gi, '\n')
    .replace(/<li\b[^>]*(>|$)/gi, '- ')
    .replace(/<[^>]*(>|$)/g, '')
    .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (whole, name: string) => {
      if (!name.startsWith('#')) return ENTITIES[name.toLowerCase()] ?? whole;
      const code = /^#x/i.test(name) ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });

/** Lines after which only the old email or a signature follows. */
const isEnd = (line: string) =>
  line.includes(MARKER) || // Our own first line, in every quote style.
  line.startsWith('>') ||
  line === '--' ||
  /^_{8,}$/.test(line) || // Outlook
  /^-{3,}.{3,60}-{3,}$/.test(line); // "-----Original Message-----"

/** "From: …", "Von: …" or "من: …", with the address of the sender. */
const isHeader = (line: string) => /^\*?[\p{L} ]{2,20}\*?\s?:\*?\s/u.test(line);

/**
 * Keeps only what the person wrote. Mail programs put a line such as "On Tue,
 * Maya wrote:" above the old email, in the language of the person and often on
 * two lines. It is recognized by its place and by its last sign.
 */
export function newTextOf(text: string): string {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(HIDDEN, '').trim());
  const end = lines.findIndex(
    (line, index) =>
      isEnd(line) ||
      // Two lines like this together are the header of an old email.
      (isHeader(line) && line.includes('@') && isHeader(lines[index + 1] ?? '')),
  );
  const kept = end === -1 ? lines : lines.slice(0, end);
  while (kept.length > 0 && !kept.at(-1)) kept.pop();
  if (end !== -1 && /[::]$/.test(kept.at(-1) ?? '')) {
    const start = kept.lastIndexOf('') + 1;
    const intro = kept.slice(start);
    // Only a short block with a date or an address, so a sentence that ends with ":" stays.
    const isIntro = /@|\d{1,2}[:.]\d{2}|\d{4}/.test(intro.join(' '));
    if (isIntro) kept.length = Math.max(start, kept.length - 3);
  }
  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const readReply = ({ text, html }: Pick<Email, 'text' | 'html'>) =>
  newTextOf(text?.trim() ? text : htmlToText(html ?? ''));
