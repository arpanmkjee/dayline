import type { Bindings } from '../env';

/**
 * The access of the owner needs this match on every request, not only a role in
 * the database. When OWNER_EMAIL changes, the earlier owner loses access at once.
 */
export const isOwner = (env: Bindings, email: string) =>
  env.OWNER_EMAIL !== '' && email.toLowerCase() === env.OWNER_EMAIL.trim().toLowerCase();
