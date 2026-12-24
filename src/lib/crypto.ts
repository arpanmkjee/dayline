const encoder = new TextEncoder();

const toHex = (bytes: ArrayBuffer | Uint8Array) =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** 256 random bits, for cookies. */
export const randomToken = () => toHex(crypto.getRandomValues(new Uint8Array(32)));

/** 128 random bits, for a link that nobody can guess. Short enough to send. */
export const randomKey = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

/** A random code from 000000 to 999999, with every code equally likely. */
export function randomCode(): string {
  const limit = Math.floor(2 ** 32 / 1_000_000) * 1_000_000;
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value);
  while ((value[0] as number) >= limit);
  return String((value[0] as number) % 1_000_000).padStart(6, '0');
}

/** Enough for random tokens. Short codes need `keyedHash`. */
export const hashToken = async (token: string) =>
  toHex(await crypto.subtle.digest('SHA-256', encoder.encode(token)));

/**
 * A six-digit code has only a million values, so a plain hash of it is easy to
 * reverse. The secret is not in the database, which makes a stolen copy useless.
 */
export async function keyedHash(secret: string | undefined, value: string): Promise<string> {
  if (!secret || secret.length < 32)
    throw new Error('AUTH_SECRET must have 32 characters or more.');
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}

export function sameHash(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  return left.byteLength === right.byteLength && crypto.subtle.timingSafeEqual(left, right);
}
