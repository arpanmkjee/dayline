/**
 * Finds settings that must never be on a live site, such as the values of
 * `.dev.vars.example`. The app checks them on each request, and
 * `npm run deploy` checks them first. The messages never contain a value.
 */

export interface Settings {
  AGENCY_NAME?: string;
  OWNER_NAME?: string;
  OWNER_EMAIL?: string;
  TIME_ZONE?: string;
  EMAIL_MODE?: string;
  EMAIL_FROM?: string;
  REPLY_ADDRESS?: string;
}

export interface Secrets {
  AUTH_SECRET?: string;
  RESEND_API_KEY?: string;
}

/** Names that are reserved for examples. No email can arrive there. */
const EXAMPLE_DOMAIN = /[@.]example(\.(com|net|org))?$/i;

export const isExampleAddress = (address: string) => EXAMPLE_DOMAIN.test(address);

export const isRealAddress = (address: string) =>
  /^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/.test(address) && !isExampleAddress(address);

export function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return name !== '';
  } catch {
    return false;
  }
}

/** The address in `Name <address>`, or the text itself. */
const addressIn = (sender: string) => sender.match(/<([^<>]*)>$/)?.[1] ?? sender;

export function settingProblems(settings: Settings): string[] {
  const problems: string[] = [];
  if (!settings.AGENCY_NAME) problems.push('AGENCY_NAME is empty.');
  if (!settings.OWNER_NAME) problems.push('OWNER_NAME is empty.');
  if (!isRealAddress(settings.OWNER_EMAIL?.trim() ?? ''))
    problems.push('OWNER_EMAIL must be a real email address.');
  if (!isTimeZone(settings.TIME_ZONE ?? ''))
    problems.push('TIME_ZONE must be a name such as Europe/Berlin.');
  if (settings.EMAIL_MODE !== 'resend')
    problems.push('EMAIL_MODE must be "resend". Other values are for local work only.');
  if (!isRealAddress(addressIn(settings.EMAIL_FROM?.trim() ?? '')))
    problems.push('EMAIL_FROM must have a real email address.');
  if (settings.REPLY_ADDRESS && !isRealAddress(settings.REPLY_ADDRESS.trim()))
    problems.push('REPLY_ADDRESS must be empty or a real email address.');
  return problems;
}

export function secretProblems(secrets: Secrets): string[] {
  const problems: string[] = [];
  if ((secrets.AUTH_SECRET ?? '').length < 32 || secrets.AUTH_SECRET?.includes('replace-me'))
    problems.push('AUTH_SECRET must be your own secret with 32 characters or more.');
  if (!secrets.RESEND_API_KEY) problems.push('RESEND_API_KEY is missing.');
  return problems;
}

/** Cloudflare sends a request to a Worker by its host name, so nobody can fake this one. */
export const isLocal = (hostname: string) =>
  ['localhost', '127.0.0.1', '[::1]'].includes(hostname) || hostname.endsWith('.localhost');
