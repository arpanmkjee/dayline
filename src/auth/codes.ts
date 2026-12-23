import type { Bindings } from '../env';
import { hashToken, keyedHash, randomCode, sameHash } from '../lib/crypto';
import { sendEmail } from '../lib/email';
import { nowInSeconds } from '../lib/time';
import { isOwner } from './owner';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
export const CODE_LIFETIME = 10 * MINUTE;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;
const MAX_CODES_PER_DAY = 15;

/** The code's hash includes the browser, so two equal codes never share a hash. */
const hashCode = (env: Bindings, browserHash: string, code: string) =>
  keyedHash(env.AUTH_SECRET, `${browserHash}:${code}`);

/** Creates the owner's account the first time the owner signs in. */
async function ensureOwner(env: Bindings, email: string): Promise<void> {
  if (!isOwner(env, email)) return;
  await env.DB.prepare(
    `INSERT INTO users (id, role, customer_id, name, email, created_at)
     VALUES (?, 'agency', NULL, ?, ?, ?) ON CONFLICT (email) DO NOTHING`,
  )
    .bind(crypto.randomUUID(), env.OWNER_NAME, email, nowInSeconds())
    .run();
}

/**
 * Emails a code when the address has access. It returns nothing on purpose:
 * the page must look the same for known and unknown addresses.
 */
export async function sendCode(env: Bindings, email: string, browserToken: string): Promise<void> {
  await ensureOwner(env, email);
  const user = await env.DB.prepare('SELECT id, role, email FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; role: string; email: string }>();
  if (!user || (user.role === 'agency' && !isOwner(env, user.email))) return;

  const code = randomCode();
  const browserHash = await hashToken(browserToken);
  const now = nowInSeconds();
  // The limits are part of the insert, so parallel requests cannot pass them.
  const created = await env.DB.prepare(
    `INSERT INTO login_codes (browser_hash, user_id, code_hash, created_at, expires_at)
     SELECT ?1, ?2, ?3, ?4, ?5
     WHERE (SELECT COUNT(*) FROM login_codes WHERE user_id = ?2 AND created_at > ?6) < ?7
       AND (SELECT COUNT(*) FROM login_codes WHERE user_id = ?2 AND created_at > ?8) < ?9
     RETURNING user_id`,
  )
    .bind(
      browserHash,
      user.id,
      await hashCode(env, browserHash, code),
      now,
      now + CODE_LIFETIME,
      now - HOUR,
      MAX_CODES_PER_HOUR,
      now - 24 * HOUR,
      MAX_CODES_PER_DAY,
    )
    .first();
  if (!created) return;

  await sendEmail(env, {
    to: user.email,
    subject: `Your sign-in code for ${env.AGENCY_NAME}`,
    text: `Your code is ${code}\n\nIt works once, for ten minutes, in the browser where you asked for it.\nIf you did not ask for a code, you can ignore this email.`,
  });
}

/** Returns the user's id when the code is right, and uses the code up. */
export async function checkCode(
  env: Bindings,
  browserToken: string,
  code: string,
): Promise<string | null> {
  const browserHash = await hashToken(browserToken);
  const now = nowInSeconds();
  // Count the attempt before looking at the code, so parallel guesses all count.
  const row = await env.DB.prepare(
    `UPDATE login_codes SET attempts = attempts + 1
     WHERE browser_hash = ? AND used_at IS NULL AND expires_at > ? AND attempts < ?
     RETURNING user_id, code_hash`,
  )
    .bind(browserHash, now, MAX_ATTEMPTS)
    .first<{ user_id: string; code_hash: string }>();
  if (!row || !sameHash(row.code_hash, await hashCode(env, browserHash, code))) return null;

  const used = await env.DB.prepare(
    'UPDATE login_codes SET used_at = ? WHERE browser_hash = ? AND used_at IS NULL RETURNING user_id',
  )
    .bind(now, browserHash)
    .first<{ user_id: string }>();
  return used?.user_id ?? null;
}

/** Codes stay for a day after they expire, because the daily limit counts them. */
export const deleteOldCodes = (db: D1Database) =>
  db
    .prepare('DELETE FROM login_codes WHERE created_at < ?')
    .bind(nowInSeconds() - 25 * HOUR)
    .run();
