import type { Viewer } from '../env';
import type { Image } from '../images/repository';
import { nowInSeconds } from '../lib/time';

export interface Comment {
  authorRole: Viewer['role'];
  authorName: string;
  authorCompany: string;
  body: string;
  images: Image[];
}

export type NewComment = Omit<Comment, 'images'>;

export interface Update {
  id: string;
  title: string;
  body: string;
  /** Empty for an update from before the team existed. */
  authorName: string;
  /** The time that went into the work, or null when nobody typed it. */
  hours: number | null;
  /** The day it was published, or null for a draft. */
  publishedOn: string | null;
  images: Image[];
  comments: Comment[];
}

export type UpdateText = Pick<Update, 'title' | 'body'>;

export interface UpdateInput extends UpdateText {
  hours?: number | null;
}

interface UpdateRow {
  id: string;
  title: string;
  body: string;
  author_name: string;
  hours: number | null;
  published_on: string | null;
}

interface CommentRow {
  id: string;
  update_id: string;
  author_role: Viewer['role'];
  author_name: string;
  author_company: string;
  body: string;
}

const COLUMNS = 'id, title, body, author_name, hours, published_on';

const toUpdate = (row: UpdateRow): Update => ({
  id: row.id,
  title: row.title,
  body: row.body,
  authorName: row.author_name,
  hours: row.hours,
  publishedOn: row.published_on,
  images: [],
  comments: [],
});

/**
 * Drafts first, then the newest update first. Only the agency gets drafts.
 * The caller must have checked that the viewer can see the project.
 */
export async function listUpdates(
  db: D1Database,
  viewer: Viewer,
  projectId: string,
): Promise<Update[]> {
  const drafts = viewer.role === 'agency' ? '' : 'AND published_at IS NOT NULL';
  const [updates, comments, images] = (await db.batch([
    db
      .prepare(
        `SELECT ${COLUMNS} FROM updates WHERE project_id = ? ${drafts}
         ORDER BY published_at IS NOT NULL, published_at DESC, created_at DESC, rowid DESC`,
      )
      .bind(projectId),
    db
      .prepare(
        `SELECT comments.id, update_id, author_role, comments.author_name, author_company, comments.body
         FROM comments JOIN updates ON updates.id = comments.update_id
         WHERE updates.project_id = ? ${drafts}
         ORDER BY comments.created_at, comments.rowid`,
      )
      .bind(projectId),
    db
      .prepare(
        `SELECT id, name, COALESCE(comment_id, update_id) AS message_id FROM images
         WHERE project_id = ? AND (comment_id IS NOT NULL OR update_id IS NOT NULL)
         ORDER BY created_at, rowid`,
      )
      .bind(projectId),
  ])) as [D1Result<UpdateRow>, D1Result<CommentRow>, D1Result<Image & { message_id: string }>];
  const imagesOf = Map.groupBy(images.results, ({ message_id }) => message_id);
  const byId = new Map(
    updates.results.map((row) => [
      row.id,
      { ...toUpdate(row), images: imagesOf.get(row.id) ?? [] },
    ]),
  );
  for (const row of comments.results) {
    byId.get(row.update_id)?.comments.push({
      authorRole: row.author_role,
      authorName: row.author_name,
      authorCompany: row.author_company,
      body: row.body,
      images: imagesOf.get(row.id) ?? [],
    });
  }
  return [...byId.values()];
}

/** For the agency: a draft or a published update, with its pictures but without its comments. */
export async function findUpdate(
  db: D1Database,
  projectId: string,
  id: string,
): Promise<Update | null> {
  const [updates, images] = (await db.batch([
    db
      .prepare(`SELECT ${COLUMNS} FROM updates WHERE id = ? AND project_id = ?`)
      .bind(id, projectId),
    db
      .prepare('SELECT id, name FROM images WHERE update_id = ? ORDER BY created_at, rowid')
      .bind(id),
  ])) as [D1Result<UpdateRow>, D1Result<Image>];
  const [row] = updates.results;
  return row ? { ...toUpdate(row), images: images.results } : null;
}

/** Without a day, the update stays a draft. */
export async function createUpdate(
  db: D1Database,
  projectId: string,
  input: UpdateInput,
  publishedOn: string | null,
  authorName: string,
): Promise<string> {
  const id = crypto.randomUUID();
  const now = nowInSeconds();
  await db
    .prepare(
      `INSERT INTO updates 
         (id, project_id, title, body, created_at, published_at, published_on, author_name, hours)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      projectId,
      input.title,
      input.body,
      now,
      publishedOn && now,
      publishedOn,
      authorName,
      input.hours ?? null,
    )
    .run();
  return id;
}

/** Changes the words and the hours. With a day, it also publishes a draft. A published update keeps its day. */
export async function saveUpdate(
  db: D1Database,
  projectId: string,
  id: string,
  input: Required<UpdateInput>,
  publishedOn: string | null,
): Promise<boolean> {
  const saved = await db
    .prepare(
      `UPDATE updates SET title = ?, body = ?, hours = ?,
         published_at = COALESCE(published_at, ?), published_on = COALESCE(published_on, ?)
       WHERE id = ? AND project_id = ? RETURNING id`,
    )
    .bind(
      input.title,
      input.body,
      input.hours,
      publishedOn && nowInSeconds(),
      publishedOn,
      id,
      projectId,
    )
    .first();
  return saved !== null;
}

export async function deleteUpdate(
  db: D1Database,
  projectId: string,
  id: string,
): Promise<boolean> {
  const deleted = await db
    .prepare('DELETE FROM updates WHERE id = ? AND project_id = ? RETURNING id')
    .bind(id, projectId)
    .first();
  return deleted !== null;
}

/** Returns null when the project has no such published update. Drafts have no comments. */
export async function addComment(
  db: D1Database,
  projectId: string,
  updateId: string,
  comment: NewComment,
  /** The id of the email that the comment came from. */
  emailId: string | null = null,
): Promise<{ id: string; updateTitle: string } | null> {
  const id = crypto.randomUUID();
  const added = await db
    .prepare(
      `INSERT INTO comments
         (id, update_id, author_role, author_name, author_company, body, created_at, customer_id,
          email_id)
       SELECT ?1, updates.id, ?2, ?3, ?4, ?5, ?6,
              CASE ?2 WHEN 'customer' THEN projects.customer_id END, ?9
       FROM updates JOIN projects ON projects.id = updates.project_id
       WHERE updates.id = ?7 AND projects.id = ?8 AND published_at IS NOT NULL
       RETURNING (SELECT title FROM updates WHERE id = update_id) AS title`,
    )
    .bind(
      id,
      comment.authorRole,
      comment.authorName,
      comment.authorCompany,
      comment.body,
      nowInSeconds(),
      updateId,
      projectId,
      emailId,
    )
    .first<{ title: string }>();
  return added && { id, updateTitle: added.title };
}

const BURST = 10 * 60;

/** False when the same side wrote on the same update in the ten minutes before. */
export async function isFirstOfBurst(db: D1Database, commentId: string): Promise<boolean> {
  const earlier = await db
    .prepare(
      `SELECT 1 FROM comments AS new JOIN comments AS earlier
         ON earlier.update_id = new.update_id AND earlier.author_role = new.author_role
        AND earlier.rowid < new.rowid AND earlier.created_at > new.created_at - ?
       WHERE new.id = ? LIMIT 1`,
    )
    .bind(BURST, commentId)
    .first();
  return earlier === null;
}

/** True when this email already became a comment. */
export const isKnownEmail = async (db: D1Database, emailId: string) =>
  (await db.prepare('SELECT 1 FROM comments WHERE email_id = ?').bind(emailId).first()) !== null;
