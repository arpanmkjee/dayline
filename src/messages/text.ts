import { type Video, videoIn } from './video';

/**
 * People write plain text with a few marks: **bold**, lines that start with
 * "- " or "1. ", links, and [words](https://link). A link to a video that is
 * alone on its line becomes a player. This file only reads the marks. It never
 * makes HTML, so a message can never contain any.
 */
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; parts: Inline[] }
  | { kind: 'link'; text: string; url: string };

export type Block =
  | { kind: 'paragraph'; parts: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'video'; video: Video; url: string };

// Each part stops at the first letter that cannot belong to it, so even a
// message that is made to be slow takes only a moment.
const MARKS = /\*\*([^*\n]+)\*\*|\[([^[\]\n]+)\]\((https?:\/\/[^\s()]+)\)|(https?:\/\/[^\s<>"]+)/g;
const LINKS = /\[([^[\]\n]+)\]\((https?:\/\/[^\s()]+)\)|(https?:\/\/[^\s<>"]+)/g;

/** A sentence can end right after a link. That mark is not a part of the link. */
function trimLink(url: string): string {
  const trimmed = url.replace(/[.,;:!?'*]{1,20}$/, '');
  return trimmed.endsWith(')') && !trimmed.includes('(') ? trimmed.slice(0, -1) : trimmed;
}

function readInline(text: string, marks = MARKS): Inline[] {
  const parts: Inline[] = [];
  let end = 0;
  const addText = (until: number) => {
    if (until > end) parts.push({ kind: 'text', text: text.slice(end, until) });
  };
  for (const match of text.matchAll(marks)) {
    const [whole] = match;
    const [bold, words, target, bare] =
      marks === MARKS ? match.slice(1) : [undefined, ...match.slice(1)];
    const url = target ?? (bare && trimLink(bare));
    if (url && !URL.canParse(url)) continue;
    addText(match.index);
    if (bold) parts.push({ kind: 'bold', parts: readInline(bold, LINKS) });
    else if (url) parts.push({ kind: 'link', text: words ?? url, url: new URL(url).href });
    end = match.index + (bare && url ? url.length : whole.length);
  }
  addText(text.length);
  return parts;
}

export function readText(text: string): Block[] {
  const blocks: Block[] = [];
  let lines: string[] = [];
  const endParagraph = () => {
    if (lines.length > 0) blocks.push({ kind: 'paragraph', parts: readInline(lines.join('\n')) });
    lines = [];
  };
  let isListOpen = false;
  for (const line of text.split(/\r?\n/)) {
    const item = /^\s{0,3}(?:[-*•]|(\d{1,3})[.)])\s+(\S.*)$/.exec(line);
    const video = /^\s*https:\/\/\S+\s*$/.test(line) ? videoIn(line.trim()) : null;
    if (item) {
      endParagraph();
      const ordered = item[1] !== undefined;
      const last = blocks.at(-1);
      const content = readInline(item[2] as string);
      if (isListOpen && last?.kind === 'list' && last.ordered === ordered) last.items.push(content);
      else blocks.push({ kind: 'list', ordered, items: [content] });
      isListOpen = true;
      continue;
    }
    isListOpen = false;
    if (video) {
      endParagraph();
      blocks.push({ kind: 'video', video, url: line.trim() });
    } else if (line.trim()) lines.push(line);
    else endParagraph();
  }
  endParagraph();
  return blocks;
}

/** The same text for an email, without the marks. */
export const toPlainText = (text: string) =>
  text
    .replace(LINKS, (whole, words, url) => (words ? `${words} (${url})` : whole))
    .replace(/\*\*([^*\n]+)\*\*/g, '$1');
