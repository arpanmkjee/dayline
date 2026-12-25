import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { ID, idParam } from '../lib/id';
import { withProject } from '../projects/middleware';
import { addFile, findFile, openFile, removeFile, type StoredFile } from './repository';
import { disposition, isPdf, MAX_FILE_SIZE, readFileName } from './rules';

import { emptyTrash } from './trash';

const FILES = `/projects/${ID}/files` as const;
const FILE = `${FILES}/${idParam('fileId')}` as const;

/** An upload is larger than any form, so the general size limit must let it pass. */
export const isUpload = ({ method, path }: { method: string; path: string }) =>
  method === 'POST' &&
  /^\/projects\/[^/]+\/(files|images|payments\/[^/]+\/invoice\/file)$|^\/home\/(photo|projects\/[^/]+\/picture)$/.test(
    path,
  );

/** Everyone who can see the project can open its files. */
export const fileRoutes = new Hono<AppEnv>();

async function send(c: Context<AppEnv>, file: StoredFile, headers: Record<string, string>) {
  const contents = await openFile(c.env, file);
  if (!contents) return c.notFound();
  return c.body(contents, 200, headers);
}

// A download never opens inside the app, whatever is in the file.
fileRoutes.get(FILE, withProject, async (c) => {
  const file = await findFile(c.env.DB, c.var.project.id, c.req.param('fileId'));
  if (!file) return c.notFound();
  return send(c, file, {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': disposition('attachment', file.name),
  });
});

// The type is fixed, so a page that is named ".pdf" still cannot run here.
fileRoutes.get(`${FILE}/view`, withProject, async (c) => {
  const file = await findFile(c.env.DB, c.var.project.id, c.req.param('fileId'));
  if (!file || !isPdf(file)) return c.notFound();
  return send(c, file, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': disposition('inline', file.name),
  });
});

/** Changes to files, for the agency only. */
export const fileAdminRoutes = new Hono<AppEnv>();

/**
 * Takes the file itself as the body, not a form. To read a form of this size
 * takes more computing time than the free plan allows. Another website cannot
 * send the X-File-Name header, so it cannot upload here.
 */
fileAdminRoutes.post(FILES, withProject, async (c) => {
  const name = readFileName(c.req.header('X-File-Name'));
  if (!name) return c.text('This file has no name that can be used. Rename it and try again.', 422);
  const size = Number(c.req.header('Content-Length'));
  const contents = c.req.raw.body;
  if (!contents || !(size > 0)) return c.text('This file is empty.', 422);
  if (size > MAX_FILE_SIZE) return c.text('This file is too large. The limit is 20 MB.', 413);
  try {
    await addFile(c.env, c.var.project.id, { name, size }, contents);
  } catch (cause) {
    console.error('A file was not stored.', cause);
    return c.text('The file was not stored. The free file storage may be full.', 503);
  }
  return c.body(null, 201, { Location: `/projects/${c.var.project.id}?notice=file-added` });
});

fileAdminRoutes.post(`${FILE}/remove`, withProject, async (c) => {
  const { id } = c.var.project;
  const removed = await removeFile(c.env.DB, id, c.req.param('fileId'));
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return removed ? c.redirect(`/projects/${id}?notice=file-removed`, 303) : c.notFound();
});
