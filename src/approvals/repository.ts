import { en, type Words } from '../i18n';
import { nowInSeconds } from '../lib/time';

/** A demo or a change that the customer approves. */
export interface Approval {
  id: string;
  title: string;
  /** It can be empty. */
  details: string;
  /** Null while it is open. After that, nothing changes any more. */
  approved: { on: string; by: string; company: string } | null;
}

export type ApprovalInput = Pick<Approval, 'title' | 'details'>;

interface ApprovalRow extends ApprovalInput {
  id: string;
  approved_on: string | null;
  approved_by: string | null;
  approved_company: string | null;
}

const COLUMNS = 'id, title, details, approved_on, approved_by, approved_company';

const toApproval = (row: ApprovalRow): Approval => ({
  id: row.id,
  title: row.title,
  details: row.details,
  approved:
    row.approved_on !== null && row.approved_by !== null
      ? { on: row.approved_on, by: row.approved_by, company: row.approved_company ?? '' }
      : null,
});

/** The newest approval first. The caller must have checked that the viewer can see the project. */
export async function listApprovals(db: D1Database, projectId: string): Promise<Approval[]> {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNS} FROM approvals WHERE project_id = ?
       ORDER BY approved_on IS NOT NULL, approved_on DESC, created_at, rowid`,
    )
    .bind(projectId)
    .all<ApprovalRow>();
  return results.map(toApproval);
}

export async function findApproval(
  db: D1Database,
  projectId: string,
  id: string,
): Promise<Approval | null> {
  const row = await db
    .prepare(`SELECT ${COLUMNS} FROM approvals WHERE id = ? AND project_id = ?`)
    .bind(id, projectId)
    .first<ApprovalRow>();
  return row && toApproval(row);
}

export async function addApproval(
  db: D1Database,
  projectId: string,
  { title, details }: ApprovalInput,
): Promise<string> {
  const id = crypto.randomUUID();
  await db
    .prepare(
      'INSERT INTO approvals (id, project_id, title, details, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(id, projectId, title, details, nowInSeconds())
    .run();
  return id;
}

/** The proof of one approval. It does not depend on the project or the person. */
export interface ApprovalRecord extends ApprovalInput {
  id: string;
  askedAt: number;
  approvedAt: number;
  personName: string;
  personEmail: string;
  company: string;
  projectName: string;
}

const RECORD = `id, title, details, asked_at AS askedAt, approved_at AS approvedAt,
  person_name AS personName, person_email AS personEmail, company, project_name AS projectName`;

/**
 * Approves for this person, and keeps the record in the same step. Returns null
 * when somebody approved it before, so the first name and time stay.
 */
export async function approve(
  db: D1Database,
  projectId: string,
  id: string,
  userId: string,
  day: string,
): Promise<ApprovalRecord | null> {
  const [record] = (await db.batch([
    db
      .prepare(
        `INSERT INTO approval_records
           (id, title, details, asked_at, approved_at, person_name, person_email, company,
            project_name)
         SELECT approvals.id, title, details, approvals.created_at, ?1, users.name, users.email,
                customers.name, projects.name
         FROM approvals
         JOIN projects ON projects.id = approvals.project_id
         JOIN customers ON customers.id = projects.customer_id
         JOIN users ON users.id = ?2
         WHERE approvals.id = ?3 AND projects.id = ?4 AND approved_on IS NULL
         RETURNING ${RECORD}`,
      )
      .bind(nowInSeconds(), userId, id, projectId),
    db
      .prepare(
        `UPDATE approvals SET approved_on = ?1,
           (approved_by, approved_company) =
             (SELECT person_name, company FROM approval_records WHERE id = ?2)
         WHERE id = ?2 AND approved_on IS NULL
           AND EXISTS (SELECT 1 FROM approval_records WHERE id = ?2)`,
      )
      .bind(day, id),
  ])) as [D1Result<ApprovalRecord>, D1Result];
  return record.results[0] ?? null;
}

export const listApprovalRecords = async (db: D1Database) =>
  (
    await db
      .prepare(`SELECT ${RECORD} FROM approval_records ORDER BY approved_at DESC, rowid DESC`)
      .all<ApprovalRecord>()
  ).results;

/** The exact time with its time zone, such as "Jan 19, 2027, 12:00:05 GMT+1". */
export const describeTime = (
  seconds: number,
  timeZone: string,
  { locale }: Pick<Words, 'locale'> = en,
) =>
  new Date(seconds * 1000).toLocaleString(locale, {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
  });

/** Only an open one. What the customer approved stays on the page. */
export async function removeApproval(
  db: D1Database,
  projectId: string,
  id: string,
): Promise<boolean> {
  const removed = await db
    .prepare(
      'DELETE FROM approvals WHERE id = ? AND project_id = ? AND approved_on IS NULL RETURNING id',
    )
    .bind(id, projectId)
    .first();
  return removed !== null;
}
