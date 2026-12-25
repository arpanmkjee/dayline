import { nowInSeconds } from '../lib/time';
import type { Phase } from './repository';

/** A phase as another tool sees it. Linear fills it from a milestone. */
export interface SourcePhase {
  /** The id in the other tool. */
  sourceId: string;
  title: string;
  endsOn: string | null;
  done: number;
  total: number;
  isStarted: boolean;
}

const MAX_TITLE = 90;

/** After this time without an answer, the numbers may be wrong. */
const MAX_AGE = 6 * 60 * 60;

/** What the agency must know about the other tool, or null when all is well. */
export function describeSource(readAt: number | null, now = nowInSeconds()): string | null {
  if (readAt === null) return 'Dayline could not read Linear yet.';
  const hours = Math.floor((now - readAt) / 3600);
  return now - readAt > MAX_AGE ? `Dayline could not read Linear for ${hours} hours.` : null;
}

interface Row {
  id: string;
  title: string;
  sourceId: string | null;
}

/**
 * Puts the phases of the other tool in the project. A phase that you made with
 * the same name becomes this phase. New phases go after the ones from the same
 * tool, and yours stay around them. What you change in Dayline stays: a name
 * or a date follows the other tool only while it is the same as there.
 */
export async function savePhases(
  db: D1Database,
  projectId: string,
  found: SourcePhase[],
): Promise<void> {
  const { results } = await db
    .prepare(
      `SELECT id, title, source_id AS sourceId FROM phases
       WHERE project_id = ? ORDER BY position, rowid`,
    )
    .bind(projectId)
    .all<Row>();

  const ids = new Map<string, string>();
  const isFree = (row: Row) => row.sourceId === null && ![...ids.values()].includes(row.id);
  for (const { sourceId, title } of found) {
    const same =
      results.find((row) => row.sourceId === sourceId) ??
      results.find((row) => isFree(row) && row.title.toLowerCase() === title.toLowerCase());
    ids.set(sourceId, same?.id ?? crypto.randomUUID());
  }

  const linked = [...ids.values()];
  // Their order comes from the other tool, in the places that they already have.
  const order: (string | null)[] = results.map(({ id }) => (linked.includes(id) ? null : id));
  const last = order.lastIndexOf(null);
  const isNew = linked.length - order.filter((id) => id === null).length;
  order.splice(last < 0 ? order.length : last + 1, 0, ...Array<null>(isNew).fill(null));
  const queue = [...linked];
  const places = order.map((id) => id ?? (queue.shift() as string));

  await db.batch([
    ...removeOthers(db, projectId, [...ids.keys()]),
    ...found.map(({ sourceId, title, endsOn, done, total, isStarted }) =>
      db
        .prepare(
          `INSERT INTO phases (id, project_id, title, ends_on, position, source_id, source_title,
                               source_ends_on, source_done, source_total, source_started)
           VALUES (?1, ?2, ?3, ?4, 0, ?5, ?3, ?4, ?6, ?7, ?8)
           ON CONFLICT (id) DO UPDATE SET
             title = CASE WHEN source_id IS NULL OR title = source_title THEN ?3 ELSE title END,
             ends_on = CASE WHEN CASE WHEN source_id IS NULL THEN ends_on IS NULL
                                      ELSE ends_on IS source_ends_on END
                            THEN ?4 ELSE ends_on END,
             source_id = ?5, source_title = ?3, source_ends_on = ?4,
             source_done = ?6, source_total = ?7, source_started = ?8`,
        )
        .bind(
          ids.get(sourceId) as string,
          projectId,
          title.slice(0, MAX_TITLE),
          endsOn,
          sourceId,
          done,
          total,
          Number(isStarted),
        ),
    ),
    ...places.map((id, index) =>
      db.prepare('UPDATE phases SET position = ? WHERE id = ?').bind(index + 1, id),
    ),
  ]);
}

/** A phase that has features stays, as one that you made. The features are your own words. */
const removeOthers = (db: D1Database, projectId: string, kept: string[]) => {
  const gone = `project_id = ? AND source_id IS NOT NULL
    AND source_id NOT IN (SELECT value FROM json_each(?))`;
  const values = [projectId, JSON.stringify(kept)];
  return [
    db
      .prepare(
        `DELETE FROM phases WHERE ${gone}
         AND NOT EXISTS (SELECT 1 FROM features WHERE phase_id = phases.id)`,
      )
      .bind(...values),
    db
      .prepare(
        `UPDATE phases SET source_id = NULL, source_title = NULL, source_ends_on = NULL,
           source_done = 0, source_total = 0, source_started = 0 WHERE ${gone}`,
      )
      .bind(...values),
  ];
};

/** The other tool no longer fills this project. */
export const forgetSource = (db: D1Database, projectId: string) =>
  db.batch([
    ...removeOthers(db, projectId, []),
    db.prepare('UPDATE projects SET source_read_at = NULL WHERE id = ?').bind(projectId),
  ]);

export const setPhaseHidden = (db: D1Database, projectId: string, id: string, hidden: boolean) =>
  db
    .prepare('UPDATE phases SET hidden = ? WHERE id = ? AND project_id = ? RETURNING id')
    .bind(Number(hidden), id, projectId)
    .first<Pick<Phase, 'id'>>();
