import type { StoredFile } from './repository';

const MEGABYTE = 1024 * 1024;

/** The free file storage of Cloudflare takes 25 MB for one file. */
export const MAX_FILE_SIZE = 20 * MEGABYTE;
const MAX_NAME = 150;

/** Browsers can show a PDF without any risk for the app. Other files are only downloaded. */
export const isPdf = ({ name }: Pick<StoredFile, 'name'>) => /\.pdf$/i.test(name);

export function describeSize(size: number): string {
  if (size < 1024) return `${size} bytes`;
  if (size < MEGABYTE) return `${Math.round(size / 1024)} KB`;
  return `${(size / MEGABYTE).toFixed(1)} MB`;
}

/**
 * Reads the name that the upload script sends. It drops folders and invisible
 * characters, because some of those can hide the real end of a name.
 */
export function readFileName(header: string | undefined): string | null {
  if (!header) return null;
  let name: string;
  try {
    name = decodeURIComponent(header);
  } catch {
    return null;
  }
  name = (name.split(/[/\\]/).at(-1) ?? '').replace(/\p{C}/gu, '').trim();
  if (name.length <= MAX_NAME) return name || null;
  const end = /\.[^.]{1,10}$/.exec(name)?.[0] ?? '';
  return name.slice(0, MAX_NAME - end.length) + end;
}

/** The header that gives the file its name, also with letters outside ASCII. */
export function disposition(kind: 'attachment' | 'inline', name: string): string {
  const plain = name.replace(/[^\x20-\x7e]|["\\%]/g, '_');
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (letter) => `%${letter.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${kind}; filename="${plain}"; filename*=UTF-8''${encoded}`;
}
