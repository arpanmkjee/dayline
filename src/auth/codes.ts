import { ACTIVE_MEMBERSHIPS } from '../customers/access';
import type { Bindings } from '../env';
import { type Language, wordsFor } from '../i18n';
import { hashToken, keyedHash, randomCode, sameHash } from '../lib/crypto';
import { sendEmail } from '../lib/email';
import { nowInSeconds } from '../lib/time';
import { isOwner } from './owner';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
export const CODE_LIFETIME = 10 * MINUTE;
const MAX_ATTEMPTS = 5;

/**
 * How many codes one person can get. The limits for one network are lower, so
 * a stranger who asks for codes again and again does not lock the person out.
 */
const LIMITS = {
  network: { hour: 5, day: 10 },
  person: { hour: 10, day: 30 },
};

/** The code's hash includes the browser, so two equal codes never share a hash. */
const hashCode = (env: Bindings, browserHash: string, code: string) =>
  keyedHash(env.AUTH_SECRET, `${browserHash}:${code}`);

/** Creates the owner's account the first time the owner signs in. */
async function ensureOwner(env: Bindings, email: string): Promise<void> {
  if (!isOwner(env, email)) return;
  await env.DB.prepare(
    `INSERT INTO users (id, role, name, email, created_at)
     VALUES (?, 'agency', ?, ?, ?) ON CONFLICT (email) DO NOTHING`,
  )
    .bind(crypto.randomUUID(), env.OWNER_NAME, email, nowInSeconds())
    .run();
}

/**
 * Emails a code when the address has access. It returns nothing on purpose:
 * the page must look the same for known and unknown addresses.
 */
export async function sendCode(
  env: Bindings,
  email: string,
  browserToken: string,
  network: string | null,
  /** The language of the page where they asked. The owner can have another one too. */
  language: Language,
): Promise<void> {
  await ensureOwner(env, email);
  const user = await env.DB.prepare(
    `SELECT id, role, email,
            EXISTS (SELECT 1 FROM ${ACTIVE_MEMBERSHIPS} WHERE user_id = users.id) AS is_member,
            EXISTS (SELECT 1 FROM team_members WHERE user_id = users.id) AS is_team
     FROM users WHERE email = ?`,
  )
    .bind(email)
    .first<{ id: string; role: string; email: string; is_member: number; is_team: number }>();
  if (!user) return;
  const hasAccess =
    user.role === 'agency' ? user.is_team || isOwner(env, user.email) : user.is_member;
  if (!hasAccess) return;

  const code = randomCode();
  const browserHash = await hashToken(browserToken);
  const networkHash = network && (await keyedHash(env.AUTH_SECRET, `network:${network}`));
  const now = nowInSeconds();
  // The limits are part of the insert, so parallel requests cannot pass them.
  const created = await env.DB.prepare(
    `INSERT INTO login_codes
       (browser_hash, user_id, code_hash, created_at, expires_at, network_hash)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6
     FROM (SELECT COUNT(*) AS day,
                  COUNT(*) FILTER (WHERE created_at > ?7) AS hour,
                  COUNT(*) FILTER (WHERE network_hash = ?6) AS network_day,
                  COUNT(*) FILTER (WHERE network_hash = ?6 AND created_at > ?7) AS network_hour
           FROM login_codes WHERE user_id = ?2 AND created_at > ?8)
     WHERE hour < ?9 AND day < ?10 AND network_hour < ?11 AND network_day < ?12
     RETURNING user_id`,
  )
    .bind(
      browserHash,
      user.id,
      await hashCode(env, browserHash, code),
      now,
      now + CODE_LIFETIME,
      networkHash,
      now - HOUR,
      now - 24 * HOUR,
      LIMITS.person.hour,
      LIMITS.person.day,
      LIMITS.network.hour,
      LIMITS.network.day,
    )
    .first();
  if (!created) return;

  const { email: words } = wordsFor(language);
  await sendEmail(env, {
    to: user.email,
    subject: words.codeSubject(env.AGENCY_NAME),
    text: words.code(code),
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
