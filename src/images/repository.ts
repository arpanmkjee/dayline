import type { Bindings, Viewer } from '../env';
import { nowInSeconds } from '../lib/time';
import { type ImageType, MAX_IMAGES_PER_DAY } from './rules';

export interface Image {
  id: string;
  name: string;
}

const DAY = 24 * 60 * 60;

/** A picture that belongs to no message yet. */
const UNUSED = 'update_id IS NULL AND comment_id IS NULL AND problem_message_id IS NULL';

/**
 * Adds the row first, because the daily limit is part of the insert, so
 * parallel uploads cannot pass it. Returns null when the limit is reached.
 */
export async function addImage(
  env: Bindings,
  viewer: Viewer,
  projectId: string,
  { name, type }: { name: string; type: ImageType },
  contents: ArrayBuffer,
): Promise<Image | null> {
  const id = crypto.randomUUID();
  const now = nowInSeconds();
  const added = await env.DB.prepare(
    `INSERT INTO images (id, project_id, uploaded_by, name, type, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6
     WHERE ?7 IS NULL
        OR (SELECT COUNT(*) FROM images WHERE uploaded_by = ?3 AND created_at > ?8) < ?7
     RETURNING id`,
  )
    .bind(
      id,
      projectId,
      viewer.userId,
      name,
      type,
      now,
      viewer.role === 'agency' ? null : MAX_IMAGES_PER_DAY,
      now - DAY,
    )
    .first();
  if (!added) return null;
  try {
    await env.FILES.put(id, contents);
  } catch (cause) {
    await env.DB.prepare('DELETE FROM images WHERE id = ?').bind(id).run();
    throw cause;
  }
  return { id, name };
}

/**
 * The pictures with these ids that the viewer can see. Customers do not get
 * the pictures of a draft, or those of a message that somebody else still writes.
 * A visitor with the public link has no id, and gets no pictures of problems.
 * The caller must have checked that the viewer can see the project.
 */
export async function findImages(
  db: D1Database,
  viewer: Viewer,
  projectId: string,
  ids: string[],
): Promise<(Image & { type: ImageType })[]> {
  if (ids.length === 0) return [];
  const access =
    viewer.role === 'agency'
      ? '?3 IS NOT NULL'
      : `(images.comment_id IS NOT NULL OR updates.published_at IS NOT NULL
          OR images.uploaded_by = ?3 OR (images.problem_message_id IS NOT NULL AND ?3 <> ''))`;
  const { results } = await db
    .prepare(
      `SELECT images.id, images.name, images.type
       FROM images LEFT JOIN updates ON updates.id = images.update_id
       WHERE images.id IN (SELECT value FROM json_each(?1)) AND images.project_id = ?2
         AND ${access}
       ORDER BY images.created_at, images.rowid`,
    )
    .bind(JSON.stringify(ids), projectId, viewer.userId)
    .all<Image & { type: ImageType }>();
  return results;
}

/**
 * Makes these the pictures of an update, a comment or a problem, and deletes others that
 * it had. People can only use their own new pictures. The caller must empty the
 * file trash.
 */
export async function setImages(
  db: D1Database,
  viewer: Viewer,
  projectId: string,
  message: { updateId: string } | { commentId: string } | { problemMessageId: string },
  ids: string[],
): Promise<void> {
  const [column, id] =
    'updateId' in message
      ? ['update_id', message.updateId]
      : 'commentId' in message
        ? ['comment_id', message.commentId]
        : ['problem_message_id', message.problemMessageId];
  const list = JSON.stringify(ids);
  await db.batch([
    db
      .prepare(
        `UPDATE images SET ${column} = ?1
         WHERE id IN (SELECT value FROM json_each(?2)) AND project_id = ?3 AND uploaded_by = ?4
           AND ${UNUSED}`,
      )
      .bind(id, list, projectId, viewer.userId),
    db
      .prepare(
        `DELETE FROM images
         WHERE ${column} = ? AND id NOT IN (SELECT value FROM json_each(?))`,
      )
      .bind(id, list),
  ]);
}

/** Pictures of messages that were never sent. The caller must empty the file trash. */
export const deleteUnusedImages = (db: D1Database) =>
  db
    .prepare(`DELETE FROM images WHERE ${UNUSED} AND created_at < ?`)
    .bind(nowInSeconds() - DAY)
    .run();
