import type { Language } from '../i18n';
import { nowInSeconds } from '../lib/time';
import { EMAIL_COLUMNS, type EmailChoice, type EmailRow, readChoice } from './emails';
import type { SettingsInput } from './form';

export interface Settings {
  name: string;
  email: string;
  language: string | null;
  emails: EmailChoice;
}

/** Keeps the language of the browser for a customer who has none yet. */
export const rememberLanguage = (db: D1Database, userId: string, language: Language) =>
  db
    .prepare(
      "UPDATE users SET language = ? WHERE id = ? AND language IS NULL AND role = 'customer'",
    )
    .bind(language, userId)
    .run();

export async function readSettings(db: D1Database, userId: string): Promise<Settings | null> {
  const row = await db
    .prepare(
      `SELECT name, email, language, ${EMAIL_COLUMNS} FROM users WHERE id = ? AND role = 'customer'`,
    )
    .bind(userId)
    .first<Omit<Settings, 'emails'> & EmailRow>();
  if (!row) return null;
  const { name, email, language } = row;
  return { name, email, language, emails: readChoice(row) };
}

/** The first summary covers the time from this choice on. */
export const saveSettings = (db: D1Database, userId: string, { language, emails }: SettingsInput) =>
  db
    .prepare(
      `UPDATE users SET language = ?1, email_updates = ?2, email_answers = ?3,
         email_needs = ?4, email_weekly = ?5,
         summary_at = CASE WHEN ?5 = 1 AND email_weekly = 0 THEN ?6 ELSE summary_at END
       WHERE id = ?7 AND role = 'customer'`,
    )
    .bind(
      language,
      Number(emails.updates),
      Number(emails.answers),
      Number(emails.needs),
      Number(emails.weekly),
      nowInSeconds(),
      userId,
    )
    .run();
