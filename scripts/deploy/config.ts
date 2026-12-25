import type { Settings } from '../../src/lib/settings.ts';

/** The parts of `wrangler.jsonc` that an installation changes. */
export interface Config {
  name: string;
  account_id?: string;
  workers_dev?: boolean;
  routes?: { pattern: string; custom_domain: boolean }[];
  /** The addresses whose emails go to the app. */
  addresses?: string[];
  ai?: { binding: string };
  vars: Settings & Record<string, string>;
  d1_databases: { binding: string; database_name: string; database_id?: string }[];
  kv_namespaces: { binding: string; id?: string }[];
}

/** Reads JSON with comments. The first group keeps strings, such as addresses with `//`. */
export const parseJsonc = (text: string) =>
  JSON.parse(text.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '$1'));

/**
 * Writes drafts in the free part of Workers AI. On the free plan it stops at
 * the daily limit, so it never costs money. It is not in `wrangler.jsonc`,
 * because local work and the tests would then need a Cloudflare account.
 */
const AI = { binding: 'AI' };

/**
 * Puts the choices of an earlier run on top of the current `wrangler.jsonc`.
 * Everything else comes from the code, so an update can change it.
 */
export function mergeConfig(base: Config, saved: Config | null): Config {
  if (!saved) return { ...structuredClone(base), ai: AI };
  const databaseId = saved.d1_databases[0]?.database_id;
  const filesId = saved.kv_namespaces[0]?.id;
  return {
    ...structuredClone(base),
    ai: AI,
    name: saved.name,
    ...(saved.account_id && { account_id: saved.account_id }),
    ...(saved.workers_dev !== undefined && { workers_dev: saved.workers_dev }),
    ...(saved.routes && { routes: saved.routes }),
    ...(saved.addresses && { addresses: saved.addresses }),
    vars: { ...base.vars, ...saved.vars },
    d1_databases: base.d1_databases.map((database) => ({
      ...database,
      database_name: saved.name,
      ...(databaseId && { database_id: databaseId }),
    })),
    kv_namespaces: base.kv_namespaces.map((namespace) => ({
      ...namespace,
      ...(filesId && { id: filesId }),
    })),
  };
}

/** `Name <address>`, with quotes when the name has characters such as a dot or a comma. */
export function sender(name: string, address: string): string {
  const safe = name.replace(/["\\\r\n]/g, '').trim();
  return /[^\p{L}\p{N} &'-]/u.test(safe) ? `"${safe}" <${address}>` : `${safe} <${address}>`;
}

export const addressOf = (from: string) => from.match(/<([^<>]*)>$/)?.[1] ?? from;

export const isAppName = (name: string) => /^[a-z0-9]([a-z0-9-]{0,48}[a-z0-9])?$/.test(name);

export const isDomain = (name: string) =>
  /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(name) &&
  !/(^|\.)example(\.(com|net|org))?$/.test(name);
