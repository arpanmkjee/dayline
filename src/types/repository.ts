import { nowInSeconds } from '../lib/time';
import type { ProjectType, TypeSettings } from './types';

interface TypeRow {
  id: string;
  name: string;
  day_count: number | null;
  email_text: number;
  remind_after: number;
  show_hours: number;
  agreed_hours: number | null;
  hours_monthly: number;
  show_problems: number;
}

const toType = (row: TypeRow): ProjectType => ({
  id: row.id,
  name: row.name,
  settings: {
    dayCount: row.day_count,
    emailText: row.email_text === 1,
    remindAfter: row.remind_after,
    showHours: row.show_hours === 1,
    agreedHours: row.agreed_hours,
    hoursMonthly: row.hours_monthly === 1,
    showProblems: row.show_problems === 1,
  },
});

/** The types that the agency saved. */
export async function listTypes(db: D1Database): Promise<ProjectType[]> {
  const { results } = await db.prepare('SELECT * FROM project_types ORDER BY name').all<TypeRow>();
  return results.map(toType);
}

/** A name that exists gets the new settings. */
export const saveType = (db: D1Database, name: string, settings: TypeSettings) =>
  db
    .prepare(
      `INSERT INTO project_types
         (id, name, day_count, email_text, remind_after, show_hours, agreed_hours,
          hours_monthly, show_problems, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (name) DO UPDATE SET
         name = excluded.name, day_count = excluded.day_count, email_text = excluded.email_text,
         remind_after = excluded.remind_after, show_hours = excluded.show_hours,
         agreed_hours = excluded.agreed_hours, hours_monthly = excluded.hours_monthly,
         show_problems = excluded.show_problems`,
    )
    .bind(
      crypto.randomUUID(),
      name,
      settings.dayCount,
      Number(settings.emailText),
      settings.remindAfter,
      Number(settings.showHours),
      settings.agreedHours,
      Number(settings.hoursMonthly),
      Number(settings.showProblems),
      nowInSeconds(),
    )
    .run();

/** Returns false when there is no such type. The projects stay as they are. */
export async function removeType(db: D1Database, id: string): Promise<boolean> {
  const removed = await db
    .prepare('DELETE FROM project_types WHERE id = ? RETURNING id')
    .bind(id)
    .first();
  return removed !== null;
}
