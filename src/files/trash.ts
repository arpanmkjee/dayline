import type { Bindings } from '../env';

/** One run stays far below the limits of the free plan. */
const MAX_FILES = 200;

/**
 * Deletes the contents of files that have no row any more. It runs after each
 * deletion and every hour, so a problem with the storage leaves nothing behind.
 */
export async function emptyTrash(env: Bindings): Promise<void> {
  const { results } = await env.DB.prepare('SELECT id FROM file_trash LIMIT ?')
    .bind(MAX_FILES)
    .all<{ id: string }>();
  if (results.length === 0) return;
  const ids = results.map(({ id }) => id);
  await Promise.all(ids.map((id) => env.FILES.delete(id)));
  await env.DB.prepare('DELETE FROM file_trash WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(ids))
    .run();
}
