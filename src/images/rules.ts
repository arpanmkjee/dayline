export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
/** For one update or one comment. */
export const MAX_IMAGES = 6;
/** What one customer can upload in 24 hours, because the free storage is small. */
export const MAX_IMAGES_PER_DAY = 30;

export type ImageType = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';

/**
 * Reads the type from the first bytes, never from the name. Only pictures that
 * cannot contain a script are accepted, so SVG is not in the list.
 */
export function imageTypeOf(contents: ArrayBuffer): ImageType | null {
  const start = String.fromCharCode(...new Uint8Array(contents.slice(0, 12)));
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (start.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (/^GIF8[79]a/.test(start)) return 'image/gif';
  if (/^RIFF[\s\S]{4}WEBP/.test(start)) return 'image/webp';
  return null;
}
