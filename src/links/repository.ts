import { findViewerById } from '../auth/sessions';
import type { Bindings, Viewer } from '../env';
import { hashToken, keyedHash } from '../lib/crypto';
import { nowInSeconds } from '../lib/time';

/** What one personal link can do. Each kind works in its own place only. */
export type LinkKind = 'reply' | 'settings';

const DAY = 24 * 60 * 60;

const LIFETIME: Record<LinkKind, number> = {
  reply: 90 * DAY,
  settings: 365 * DAY,
};

const TOKEN_LENGTH = 32;

/**
 * Makes the secret for each person, in the same order. A reply also needs
 * its update. The same person and update always get
 * the same secret, so an email that is tried again does not change, and the
 * earlier emails about it keep working. The database has only the hash.
 */
export async function createPersonalLinks(
  env: Bindings,
  kind: LinkKind,
  userIds: string[],
  updateId: string | null = null,
): Promise<string[]> {
  if (userIds.length === 0) return [];
  const tokens = await Promise.all(
    userIds.map(async (userId) =>
      (await keyedHash(env.AUTH_SECRET, `link:${kind}:${userId}:${updateId ?? ''}`)).slice(
        0,
        TOKEN_LENGTH,
      ),
    ),
  );
  const expiresAt = nowInSeconds() + LIFETIME[kind];
  const hashes = await Promise.all(tokens.map(hashToken));
  await env.DB.batch(
    userIds.map((userId, index) =>
      env.DB.prepare(
        `INSERT INTO personal_links
           (token_hash, kind, user_id, update_id, expires_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (token_hash) DO UPDATE SET expires_at = excluded.expires_at`,
      ).bind(hashes[index] as string, kind, userId, updateId, expiresAt),
    ),
  );
  return tokens;
}

interface PersonalLink {
  viewer: Viewer;
  email: string;
  /** Only a reply has these. */
  projectId: string | null;
  updateId: string | null;
}

/**
 * Returns null for a wrong or old secret, and for a person who has no access
 * any more. The caller must still check that the person can see the project.
 */
export async function findPersonalLink(
  env: Bindings,
  kind: LinkKind,
  token: string,
): Promise<PersonalLink | null> {
  const row = await env.DB.prepare(
    `SELECT user_id, users.email, update_id AS updateId, project_id AS projectId
     FROM personal_links
     JOIN users ON users.id = personal_links.user_id
     LEFT JOIN updates ON updates.id = update_id
     WHERE token_hash = ? AND kind = ? AND expires_at > ?`,
  )
    .bind(await hashToken(token), kind, nowInSeconds())
    .first<Omit<PersonalLink, 'viewer'> & { user_id: string }>();
  if (!row) return null;
  const { user_id, ...link } = row;
  const viewer = await findViewerById(env, user_id);
  return viewer && { ...link, viewer };
}

export const deleteExpiredLinks = (db: D1Database) =>
  db.prepare('DELETE FROM personal_links WHERE expires_at <= ?').bind(nowInSeconds()).run();
