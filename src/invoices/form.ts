import { checkText, checkUrl, type Parsed, result } from '../lib/form';
import type { InvoiceLink } from './repository';

/** An invoice is a short document, and all files share 1 GB of free storage. */
export const MAX_INVOICE_SIZE = 5 * 1024 * 1024;
export const MAX_NUMBER = 40;

export const checkNumber = (number: string) =>
  number ? checkText(number, 'a number', MAX_NUMBER) : undefined;

export function parseInvoiceLink(values: {
  number: string;
  url: string;
}): Parsed<InvoiceLink, 'number' | 'url'> {
  const url = values.url ? checkUrl(values.url) : 'Choose a PDF, or paste a link.';
  return result(
    { number: values.number, url: url ? '' : new URL(values.url).href },
    { number: checkNumber(values.number), url },
  );
}

/** Reads the number that the upload script sends in a header, or null when it cannot be used. */
export function readNumber(header: string | undefined): string | null {
  try {
    const number = decodeURIComponent(header ?? '')
      .replace(/\p{C}/gu, '')
      .trim();
    return checkNumber(number) ? null : number;
  } catch {
    return null;
  }
}
