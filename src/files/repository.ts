import type { Bindings } from '../env';
import { nowInSeconds } from '../lib/time';

export interface StoredFile {
  id: string;
  name: string;
  size: number;
}

/**
 * Stores the contents first, so every file in a list can be opened. The
 * contents go straight to the storage, without a copy in memory.
 */
export async function addFile(
  env: Bindings,
  projectId: string,
  file: Omit<StoredFile, 'id'>,
  contents: ReadableStream,
): Promise<void> {
  const id = crypto.randomUUID();
  await env.FILES.put(id, contents);
  try {
    await env.DB.prepare(
      'INSERT INTO files (id, project_id, name, size, created_at) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(id, projectId, file.name, file.size, nowInSeconds())
      .run();
  } catch (cause) {
    await env.FILES.delete(id);
    throw cause;
  }
}

export const findFile = (db: D1Database, projectId: string, id: string) =>
  db
    .prepare('SELECT id, name, size FROM files WHERE id = ? AND project_id = ?')
    .bind(id, projectId)
    .first<StoredFile>();

export const openFile = (env: Bindings, { id }: StoredFile) => env.FILES.get(id, 'stream');

/** Returns false when the project has no such file. Without its row, it is closed at once. */
export async function removeFile(env: Bindings, projectId: string, id: string): Promise<boolean> {
  const removed = await env.DB.prepare(
    'DELETE FROM files WHERE id = ? AND project_id = ? RETURNING id',
  )
    .bind(id, projectId)
    .first();
  if (!removed) return false;
  await env.FILES.delete(id);
  return true;
}
