import type { Language } from '../i18n';
import { nowInSeconds } from '../lib/time';

export interface Settings {
  name: string;
  email: string;
  language: string | null;
  weekly: boolean;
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
      "SELECT name, email, language, weekly_summary FROM users WHERE id = ? AND role = 'customer'",
    )
    .bind(userId)
    .first<Omit<Settings, 'weekly'> & { weekly_summary: number }>();
  if (!row) return null;
  const { weekly_summary, ...person } = row;
  return { ...person, weekly: weekly_summary === 1 };
}

/** The first summary covers the time from this choice on. */
export const saveSettings = (
  db: D1Database,
  userId: string,
  { language, weekly }: { language: Language; weekly: boolean },
) =>
  db
    .prepare(
      `UPDATE users SET language = ?1, weekly_summary = ?2,
         summary_at = CASE WHEN ?2 = 1 AND weekly_summary = 0 THEN ?3 ELSE summary_at END
       WHERE id = ?4 AND role = 'customer'`,
    )
    .bind(language, Number(weekly), nowInSeconds(), userId)
    .run();
