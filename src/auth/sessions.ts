import type { Bindings, Viewer } from '../env';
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

interface SessionRow {
  user_id: string;
  role: 'agency' | 'customer';
  name: string;
  email: string;
  customer_id: string | null;
  customer_name: string | null;
}

/** Reads the person again on every request, so removed access ends at once. */
export async function findViewer(env: Bindings, token: string): Promise<Viewer | null> {
  const row = await env.DB.prepare(
    `SELECT users.id AS user_id, users.role, users.name, users.email, users.customer_id,
            customers.name AS customer_name
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     LEFT JOIN customers ON customers.id = users.customer_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
  )
    .bind(await hashToken(token), nowInSeconds())
    .first<SessionRow>();
  if (!row) return null;
  const person = { userId: row.user_id, name: row.name };
  if (row.role === 'agency') return isOwner(env, row.email) ? { ...person, role: 'agency' } : null;
  if (row.customer_id === null || row.customer_name === null) return null;
  return {
    ...person,
    role: 'customer',
    customerId: row.customer_id,
    customerName: row.customer_name,
  };
}

export const deleteSession = async (db: D1Database, token: string) =>
  db
    .prepare('DELETE FROM sessions WHERE token_hash = ?')
    .bind(await hashToken(token))
    .run();

export const deleteExpiredSessions = (db: D1Database) =>
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(nowInSeconds()).run();
