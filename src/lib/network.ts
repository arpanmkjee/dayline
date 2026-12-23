import type { Context } from 'hono';

/**
 * The network of the visitor, as Cloudflare saw it. An IPv6 home has at least
 * 2^64 addresses, so only the first half counts. Null when it is not known.
 */
export function networkOf(c: Context): string | null {
  const address = c.req.header('CF-Connecting-IP');
  if (!address?.includes(':')) return address ?? null;
  const [start = '', end] = address.split('::');
  const groups = start.split(':').filter(Boolean);
  const last = end?.split(':').filter(Boolean) ?? [];
  const zeros = Array.from({ length: Math.max(0, 8 - groups.length - last.length) }, () => '0');
  return [...groups, ...zeros, ...last]
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':');
}
