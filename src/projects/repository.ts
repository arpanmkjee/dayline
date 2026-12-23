import type { Viewer } from '../env';
import { nowInSeconds } from '../lib/time';

export interface Project {
  id: string;
  name: string;
  summary: string;
  startDate: string;
  dayCount: number;
}

export type ProjectInput = Omit<Project, 'id'>;

export interface ProjectWithCustomers extends Project {
  /** Companies that can see the project. Empty for a customer's own view. */
  customerNames: string[];
}

interface ProjectRow {
  id: string;
  name: string;
  summary: string;
  start_date: string;
  day_count: number;
  customer_names: string;
}

/**
 * The access rule, in one place. The agency sees every project, and a customer
 * sees only the projects that were opened to their company. Every read of a
 * project goes through here.
 */
async function selectVisible(
  db: D1Database,
  viewer: Viewer,
  projectId: string | null,
): Promise<ProjectWithCustomers[]> {
  const isAgency = viewer.role === 'agency';
  // A customer never learns which other companies can see the project.
  const names = isAgency
    ? `(SELECT json_group_array(name) FROM (
         SELECT customers.name FROM project_customers
         JOIN customers ON customers.id = project_customers.customer_id
         WHERE project_customers.project_id = projects.id ORDER BY customers.name))`
    : `'[]'`;
  const access = isAgency
    ? '?1 IS NULL'
    : 'EXISTS (SELECT 1 FROM project_customers WHERE project_id = projects.id AND customer_id = ?1)';
  const { results } = await db
    .prepare(
      `SELECT id, name, summary, start_date, day_count, ${names} AS customer_names
       FROM projects
       WHERE ${access} AND (?2 IS NULL OR id = ?2)
       ORDER BY start_date DESC, name`,
    )
    .bind(isAgency ? null : viewer.customerId, projectId)
    .all<ProjectRow>();
  return results.map((row) => ({
    id: row.id,
    name: row.name,
    summary: row.summary,
    startDate: row.start_date,
    dayCount: row.day_count,
    customerNames: JSON.parse(row.customer_names) as string[],
  }));
}

export const listVisibleProjects = (db: D1Database, viewer: Viewer) =>
  selectVisible(db, viewer, null);

/** Returns null both for a missing project and for one that the viewer cannot see. */
export const findVisibleProject = async (db: D1Database, viewer: Viewer, id: string) =>
  (await selectVisible(db, viewer, id))[0] ?? null;

/** Adds a project and opens it to one customer, if there is one. */
export async function createProject(
  db: D1Database,
  input: ProjectInput,
  customerId: string | null,
): Promise<string> {
  const id = crypto.randomUUID();
  const project = db
    .prepare(
      `INSERT INTO projects (id, name, summary, start_date, day_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, input.name, input.summary, input.startDate, input.dayCount, nowInSeconds());
  const access = db
    .prepare('INSERT INTO project_customers (project_id, customer_id) VALUES (?, ?)')
    .bind(id, customerId);
  await db.batch(customerId ? [project, access] : [project]);
  return id;
}

/** Returns false when the project does not exist. */
export async function updateProject(
  db: D1Database,
  id: string,
  input: ProjectInput,
): Promise<boolean> {
  const updated = await db
    .prepare(
      `UPDATE projects SET name = ?, summary = ?, start_date = ?, day_count = ?
       WHERE id = ? RETURNING id`,
    )
    .bind(input.name, input.summary, input.startDate, input.dayCount, id)
    .first();
  return updated !== null;
}

export interface CardDetails {
  /** The title of the newest published update. */
  latestUpdate: string | null;
  nextDate: { title: string; date: string } | null;
}

/** What the cards show, for projects that the viewer can see. */
export async function readCardDetails(
  db: D1Database,
  projects: Project[],
  today: string,
): Promise<Map<string, CardDetails>> {
  const { results } = await db
    .prepare(
      `SELECT projects.id,
         (SELECT title FROM updates
          WHERE project_id = projects.id AND published_at IS NOT NULL
          ORDER BY published_at DESC, created_at DESC, rowid DESC LIMIT 1) AS latest_update,
         next.title AS next_title, next.date AS next_date
       FROM projects
       LEFT JOIN milestones AS next ON next.rowid = (
         SELECT rowid FROM milestones WHERE project_id = projects.id AND date >= ?1
         ORDER BY date, rowid LIMIT 1)
       WHERE projects.id IN (SELECT value FROM json_each(?2))`,
    )
    .bind(today, JSON.stringify(projects.map(({ id }) => id)))
    .all<{
      id: string;
      latest_update: string | null;
      next_title: string | null;
      next_date: string | null;
    }>();
  return new Map(
    results.map((row) => [
      row.id,
      {
        latestUpdate: row.latest_update,
        nextDate:
          row.next_title !== null && row.next_date !== null
            ? { title: row.next_title, date: row.next_date }
            : null,
      },
    ]),
  );
}

/** The names of the customer people who can see the project. */
export async function listReaders(db: D1Database, projectId: string): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT users.name FROM users
       JOIN project_customers ON project_customers.customer_id = users.customer_id
       WHERE project_customers.project_id = ? ORDER BY users.name`,
    )
    .bind(projectId)
    .all<{ name: string }>();
  return results.map(({ name }) => name);
}
