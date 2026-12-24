/**
 * The address of the app, such as https://portal.example.com. A job that runs
 * on a schedule has no request to read it from, so the app remembers it when
 * someone from the agency signs in. Nobody else can change it.
 */
export const rememberOrigin = (db: D1Database, origin: string, userId: string) =>
  db
    .prepare(
      `INSERT INTO settings (name, value)
       SELECT 'origin', ? FROM users WHERE id = ? AND role = 'agency'
       ON CONFLICT (name) DO UPDATE SET value = excluded.value`,
    )
    .bind(origin, userId)
    .run();

export const readOrigin = (db: D1Database) =>
  db.prepare("SELECT value FROM settings WHERE name = 'origin'").first<string>('value');
