import { nowInSeconds } from '../lib/time';

/** Something that the agency needs from the customer. */
export interface Request {
  id: string;
  title: string;
  neededBy: string | null;
  /** The day the agency got it, or null while the agency waits. */
  receivedOn: string | null;
}

export type RequestInput = Pick<Request, 'title' | 'neededBy'>;

/** The most urgent first. The caller must have checked that the viewer can see the project. */
export const listRequests = async (db: D1Database, projectId: string) =>
  (
    await db
      .prepare(
        `SELECT id, title, needed_by AS neededBy, received_on AS receivedOn
         FROM requests WHERE project_id = ?
         ORDER BY needed_by IS NULL, needed_by, created_at, rowid`,
      )
      .bind(projectId)
      .all<Request>()
  ).results;

export async function addRequest(
  db: D1Database,
  projectId: string,
  { title, neededBy }: RequestInput,
): Promise<string> {
  const id = crypto.randomUUID();
  await db
    .prepare(
      'INSERT INTO requests (id, project_id, title, needed_by, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(id, projectId, title, neededBy, nowInSeconds())
    .run();
  return id;
}

/** Without a day, the agency waits again. Returns false when the project has no such request. */
export async function setReceived(
  db: D1Database,
  projectId: string,
  id: string,
  receivedOn: string | null,
): Promise<boolean> {
  const changed = await db
    .prepare('UPDATE requests SET received_on = ? WHERE id = ? AND project_id = ? RETURNING id')
    .bind(receivedOn, id, projectId)
    .first();
  return changed !== null;
}

export async function removeRequest(
  db: D1Database,
  projectId: string,
  id: string,
): Promise<boolean> {
  const removed = await db
    .prepare('DELETE FROM requests WHERE id = ? AND project_id = ? RETURNING id')
    .bind(id, projectId)
    .first();
  return removed !== null;
}

const BURST = 10 * 60;

/** False when the agency asked for something else on this project in the ten minutes before. */
export async function isFirstRequestOfBurst(db: D1Database, id: string): Promise<boolean> {
  const earlier = await db
    .prepare(
      `SELECT 1 FROM requests AS new JOIN requests AS earlier
         ON earlier.project_id = new.project_id
        AND earlier.rowid < new.rowid AND earlier.created_at > new.created_at - ?
       WHERE new.id = ? LIMIT 1`,
    )
    .bind(BURST, id)
    .first();
  return earlier === null;
}
