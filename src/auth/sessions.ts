import { ACTIVE_MEMBERSHIPS } from '../customers/access';
import type { Bindings, Viewer } from '../env';
import { isLanguage, type Language } from '../i18n';
import { hashToken, randomToken } from '../lib/crypto';
import { nowInSeconds } from '../lib/time';
import { isOwner } from './owner';

export const SESSION_LIFETIME = 30 * 24 * 60 * 60;

/** Returns the token for the cookie. The database keeps only its hash. */
export async function createSession(db: D1Database, userId: string): Promise<string> {
  const token = randomToken();
  const now = nowInSeconds();
  await db
    .prepare(
      'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    )
    .bind(await hashToken(token), userId, now, now + SESSION_LIFETIME)
    .run();
  return token;
}

interface PersonRow {
  user_id: string;
  role: 'agency' | 'customer';
  name: string;
  email: string;
  language: string | null;
  is_team: number;
  companies: string;
}

/** Reads a person with their access now. The condition finds the user. */
async function readViewer(
  env: Bindings,
  condition: string,
  ...values: (string | number)[]
): Promise<Viewer | null> {
  const row = await env.DB.prepare(
    `SELECT users.id AS user_id, users.role, users.name, users.email, users.language,
            EXISTS (SELECT 1 FROM team_members WHERE user_id = users.id) AS is_team,
            (SELECT json_group_array(name) FROM (
               SELECT customers.name FROM ${ACTIVE_MEMBERSHIPS} AS memberships
               JOIN customers ON customers.id = memberships.customer_id
               WHERE memberships.user_id = users.id ORDER BY customers.name)) AS companies
     FROM users WHERE ${condition}`,
  )
    .bind(...values)
    .first<PersonRow>();
  if (!row) return null;
  const person = { userId: row.user_id, name: row.name };
  if (row.role === 'agency') {
    const owner = isOwner(env, row.email);
    return owner || row.is_team
      ? { ...person, language: 'en', role: 'agency', isOwner: owner }
      : null;
  }
  const language: Language = isLanguage(row.language) ? row.language : 'en';
  const companies = JSON.parse(row.companies) as string[];
  return companies.length > 0 ? { ...person, language, role: 'customer', companies } : null;
}

/** Reads the person again on every request, so removed access ends at once. */
export const findViewer = async (env: Bindings, token: string) =>
  readViewer(
    env,
    'users.id = (SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?)',
    await hashToken(token),
    nowInSeconds(),
  );

/** For a person who did not sign in, but used a personal link from an email. */
export const findViewerById = (env: Bindings, userId: string) =>
  readViewer(env, 'users.id = ?', userId);

export const deleteSession = async (db: D1Database, token: string) =>
  db
    .prepare('DELETE FROM sessions WHERE token_hash = ?')
    .bind(await hashToken(token))
    .run();

export const deleteExpiredSessions = (db: D1Database) =>
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(nowInSeconds()).run();
