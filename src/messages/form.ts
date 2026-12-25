import { en, type Words } from '../i18n';
import type { Image } from '../images/repository';
import { MAX_IMAGES } from '../images/rules';
import { checkText } from '../lib/form';

/** A message can be only pictures, so its text can be empty when it has one. */
export function checkMessage(
  text: string,
  images: unknown[],
  label: string,
  max: number,
): string | undefined {
  if (images.length > MAX_IMAGES) return `Use ${MAX_IMAGES} images or fewer.`;
  return text || images.length === 0 ? checkText(text, label, max) : undefined;
}

/** The same for a comment, which a customer reads in their own language. */
export function checkComment(
  text: string,
  images: unknown[],
  max: number,
  t: Words = en,
): string | undefined {
  if (images.length > MAX_IMAGES) return t.editor.tooMany(MAX_IMAGES);
  if (!text && images.length === 0) return t.updates.enter;
  if (text.length > max) return t.updates.tooLong(max);
}

export interface Message {
  body: string;
  images: Image[];
}
