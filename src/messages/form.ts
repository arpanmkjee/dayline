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

export interface Message {
  body: string;
  images: Image[];
}
