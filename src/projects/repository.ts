import { ACTIVE_MEMBERSHIPS } from '../customers/access';
import type { CustomerName } from '../customers/repository';
import { randomKey } from '../lib/crypto';
import { nowInSeconds } from '../lib/time';
import { IS_ASKED } from '../plan/payments';
import { EMAIL_COLUMNS, type EmailChoice, type EmailRow, readChoice } from '../settings/emails';

export interface Project {
  id: string;
  name: string;
  summary: string;
  startDate: string;
  /** Null for a project without an end date. */
  dayCount: number | null;
  /** The day that the agency finished the project, or null while it runs. */
  finishedOn: string | null;
  /** An archived project cannot change. */
  archivedOn: string | null;
  /** The email about an update contains its text. */
  emailText: boolean;
  /** Days without an update before the agency gets a reminder. 0 is never. */
  remindAfter: number;
  /** Dayline reads new work here to write a draft. It looks like "northlight/shop". */
  repository: string | null;
  /** The address of the Linear project that fills the phases. */
  linearProject: string | null;
  /** When Dayline last read it, in seconds. Null when it never answered. */
  sourceReadAt: number | null;
  /** The customer pays by the hour, and sees how many hours went into the work. */
  showHours: boolean;
  /** The hours that both sides agreed on, or null when there is no fixed number. */
  agreedHours: number | null;
  /** The hours, and the agreed number, start again each month. */
  hoursMonthly: boolean;
  /** The customer can report problems, and sees what happens to them. */
  showProblems: boolean;
  /** The secret part of the public link, or null when the link is off. */
  shareToken: string | null;
  /** The one company that can see the project, if any. */
  customer: CustomerName | null;
}

export type ProjectInput = Pick<
  Project,
  | 'name'
  | 'summary'
  | 'startDate'
  | 'dayCount'
  | 'emailText'
  | 'remindAfter'
  | 'repository'
  | 'linearProject'
  | 'showHours'
  | 'agreedHours'
  | 'hoursMonthly'
  | 'showProblems'
>;

interface ProjectRow {
  id: string;
  name: string;
  summary: string;
  start_date: string;
  day_count: number | null;
  finished_on: string | null;
  archived_on: string | null;
  email_text: number;
  remind_after: number;
  repository: string | null;
  linear_project: string | null;
  source_read_at: number | null;
  show_hours: number;
  agreed_hours: number | null;
  hours_monthly: number;
  show_problems: number;
  share_token: string | null;
  customer_id: string | null;
  customer_name: string | null;
}

const COLUMNS = `projects.id, projects.name, summary, start_date, day_count, finished_on,
  projects.archived_on, email_text, remind_after, repository, linear_project, source_read_at,
  show_hours, agreed_hours, hours_monthly, show_problems, share_token,
  customer_id, customers.name AS customer_name`;

const toProject = (row: ProjectRow): Project => ({
  id: row.id,
  name: row.name,
  summary: row.summary,
  startDate: row.start_date,
  dayCount: row.day_count,
  finishedOn: row.finished_on,
  archivedOn: row.archived_on,
  emailText: row.email_text === 1,
  remindAfter: row.remind_after,
  repository: row.repository,
  linearProject: row.linear_project,
  sourceReadAt: row.source_read_at,
  showHours: row.show_hours === 1,
  agreedHours: row.agreed_hours,
  hoursMonthly: row.hours_monthly === 1,
  showProblems: row.show_problems === 1,
  shareToken: row.share_token,
  customer:
    row.customer_id !== null && row.customer_name !== null
      ? { id: row.customer_id, name: row.customer_name }
      : null,
});

/** What the access rule needs to know about a person. */
type Who =
  { role: 'agency'; userId: string; isOwner: boolean } | { role: 'customer'; userId: string };

/**
 * The access rule for people who sign in, in one place. The owner sees every project, a team member
 * sees the projects that the owner chose for them, and a customer sees only the
 * projects of the companies they are a member of. Only the
 * public link has a rule of its own, in `findSharedProject`.
 */
async function selectVisible(
  db: D1Database,
  viewer: Who,
  projectId: string | null,
): Promise<Project[]> {
  const access =
    viewer.role === 'agency'
      ? viewer.isOwner
        ? '?1 IS NOT NULL'
        : 'projects.id IN (SELECT project_id FROM project_team WHERE user_id = ?1)'
      : `projects.customer_id IN (SELECT customer_id FROM ${ACTIVE_MEMBERSHIPS} WHERE user_id = ?1)`;
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNS}
       FROM projects LEFT JOIN customers ON customers.id = projects.customer_id
       WHERE ${access} AND (?2 IS NULL OR projects.id = ?2)
       ORDER BY start_date DESC, projects.name`,
    )
    .bind(viewer.userId, projectId)
    .all<ProjectRow>();
  return results.map(toProject);
}

export const listVisibleProjects = (db: D1Database, viewer: Who) => selectVisible(db, viewer, null);

/** Returns null both for a missing project and for one that the viewer cannot see. */
export const findVisibleProject = async (db: D1Database, viewer: Who, id: string) =>
  (await selectVisible(db, viewer, id))[0] ?? null;

/** The project of a public link. The people of an archived customer have no access here either. */
export async function findSharedProject(db: D1Database, token: string): Promise<Project | null> {
  const row = await db
    .prepare(
      `SELECT ${COLUMNS}
       FROM projects LEFT JOIN customers ON customers.id = projects.customer_id
       WHERE share_token = ? AND customers.archived_on IS NULL`,
    )
    .bind(token)
    .first<ProjectRow>();
  return row && toProject(row);
}

export async function createProject(
  db: D1Database,
  input: ProjectInput,
  customerId: string | null,
): Promise<string> {
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO projects 
         (id, name, summary, start_date, day_count, email_text, remind_after, customer_id,
          created_at, share_token, repository, show_hours, agreed_hours, hours_monthly,
          show_problems, linear_project)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.name,
      input.summary,
      input.startDate,
      input.dayCount,
      Number(input.emailText),
      input.remindAfter,
      customerId,
      nowInSeconds(),
      randomKey(),
      input.repository,
      Number(input.showHours),
      input.agreedHours,
      Number(input.hoursMonthly),
      Number(input.showProblems),
      input.linearProject,
    )
    .run();
  return id;
}

/**
 * Returns false, and changes nothing, when the project has comments or problems from
 * another company. The new company must not read those. The earlier company
 * knows the public link, so the project gets a new one.
 */
export async function updateProject(
  db: D1Database,
  id: string,
  input: ProjectInput,
  customerId: string | null,
): Promise<boolean> {
  const updated = await db
    .prepare(
      `UPDATE projects
       SET name = ?1, summary = ?2, start_date = ?3, day_count = ?4, customer_id = ?5, email_text = ?7,
           remind_after = ?8, repository = ?10, show_hours = ?11, agreed_hours = ?12, hours_monthly = ?13,
           show_problems = ?14, linear_project = ?15,
           share_token = CASE
             WHEN share_token IS NOT NULL AND customer_id IS NOT NULL AND customer_id IS NOT ?5 THEN ?9
             ELSE share_token END
       WHERE id = ?6 AND (?5 IS NULL OR NOT EXISTS (
         SELECT 1 FROM comments JOIN updates ON updates.id = comments.update_id
         WHERE updates.project_id = ?6 AND comments.author_role = 'customer'
           AND comments.customer_id IS NOT ?5
         UNION ALL
         SELECT 1 FROM problem_messages JOIN problems ON problems.id = problem_messages.problem_id
         WHERE problems.project_id = ?6 AND problem_messages.author_role = 'customer'
           AND problem_messages.customer_id IS NOT ?5))
       RETURNING id`,
    )
    .bind(
      input.name,
      input.summary,
      input.startDate,
      input.dayCount,
      customerId,
      id,
      Number(input.emailText),
      input.remindAfter,
      randomKey(),
      input.repository,
      Number(input.showHours),
      input.agreedHours,
      Number(input.hoursMonthly),
      Number(input.showProblems),
      input.linearProject,
    )
    .first();
  return updated !== null;
}

/** Without a token, the public link is off. A token is never used again. */
export const setShareToken = (db: D1Database, id: string, token: string | null) =>
  db.prepare('UPDATE projects SET share_token = ? WHERE id = ?').bind(token, id).run();

/** Without a day, the project is open again. */
export const setArchived = (db: D1Database, id: string, archivedOn: string | null) =>
  db.prepare('UPDATE projects SET archived_on = ? WHERE id = ?').bind(archivedOn, id).run();

/** Everything in the project goes with it. The caller must empty the file trash. */
export const deleteProject = (db: D1Database, id: string) =>
  db.prepare('DELETE FROM projects WHERE id = ?').bind(id).run();

/** Without a day, the project runs again. */
export const setFinished = (db: D1Database, id: string, finishedOn: string | null) =>
  db.prepare('UPDATE projects SET finished_on = ? WHERE id = ?').bind(finishedOn, id).run();

export interface CardDetails {
  /** The title of the newest published update. */
  latestUpdate: string | null;
  nextDate: { title: string; date: string } | null;
  /** What the agency still needs from the customer, with the open approvals and payments. */
  waiting: number;
  /** What the customer reported and the agency has not fixed. */
  openProblems: number;
  lateDates: number;
  /** Dates in the past that the agency has not marked as done, late or moved. */
  unconfirmedDates: number;
}

/** What the cards show, for projects that the viewer can see. */
export async function readCardDetails(
  db: D1Database,
  projects: Project[],
  today: string,
  canSeePayments: boolean,
): Promise<Map<string, CardDetails>> {
  const { results } = await db
    .prepare(
      `SELECT projects.id,
         (SELECT title FROM updates
          WHERE project_id = projects.id AND published_at IS NOT NULL
          ORDER BY published_at DESC, created_at DESC, rowid DESC LIMIT 1) AS latest_update,
         (SELECT COUNT(*) FROM requests
          WHERE project_id = projects.id AND received_on IS NULL)
         + (SELECT COUNT(*) FROM approvals
            WHERE project_id = projects.id AND approved_on IS NULL)
         + (SELECT COUNT(*) FROM payments
            WHERE ?3 = 1 AND project_id = projects.id AND ${IS_ASKED}) AS waiting,
         (SELECT COUNT(*) FROM problems
          WHERE project_id = projects.id AND show_problems = 1
            AND state IN ('received', 'in_progress')) AS open_problems,
         (SELECT COUNT(*) FROM milestones
          WHERE project_id = projects.id AND status = 'late') AS late_dates,
         (SELECT COUNT(*) FROM milestones
          WHERE project_id = projects.id AND status = 'planned' AND date < ?1) AS unconfirmed_dates,
         next.title AS next_title, next.date AS next_date
       FROM projects
       LEFT JOIN milestones AS next ON next.rowid = (
         SELECT rowid FROM milestones WHERE project_id = projects.id AND date >= ?1 AND status <> 'done'
         ORDER BY date, rowid LIMIT 1)
       WHERE projects.id IN (SELECT value FROM json_each(?2))`,
    )
    .bind(today, JSON.stringify(projects.map(({ id }) => id)), Number(canSeePayments))
    .all<{
      id: string;
      latest_update: string | null;
      waiting: number;
      open_problems: number;
      late_dates: number;
      unconfirmed_dates: number;
      next_title: string | null;
      next_date: string | null;
    }>();
  return new Map(
    results.map((row) => [
      row.id,
      {
        latestUpdate: row.latest_update,
        waiting: row.waiting,
        openProblems: row.open_problems,
        lateDates: row.late_dates,
        unconfirmedDates: row.unconfirmed_dates,
        nextDate:
          row.next_title !== null && row.next_date !== null
            ? { title: row.next_title, date: row.next_date }
            : null,
      },
    ]),
  );
}

export interface Reader {
  id: string;
  name: string;
  email: string;
  /** Null until the person signs in for the first time or chooses one. */
  language: string | null;
  emails: EmailChoice;
}

/** The customer people who can see the project. */
export async function listReaders(db: D1Database, projectId: string): Promise<Reader[]> {
  const { results } = await db
    .prepare(
      `SELECT users.id, users.name, users.email, users.language, ${EMAIL_COLUMNS} FROM users
       JOIN ${ACTIVE_MEMBERSHIPS} AS memberships ON memberships.user_id = users.id
       JOIN projects ON projects.customer_id = memberships.customer_id
       WHERE projects.id = ? ORDER BY users.name`,
    )
    .bind(projectId)
    .all<Omit<Reader, 'emails'> & EmailRow>();
  return results.map(({ id, name, email, language, ...row }) => ({
    id,
    name,
    email,
    language,
    emails: readChoice(row),
  }));
}
