import { type Context, Hono } from 'hono';
import type { AppEnv, Viewer } from '../env';
import { disposition, readFileName } from '../files/rules';
import { readForm } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { withProject } from '../projects/middleware';
import { addImage, findImages } from './repository';
import { imageTypeOf, MAX_IMAGE_SIZE } from './rules';

const IMAGES = `/projects/${ID}/images` as const;

/** The pictures that a form sends with its message. */
export async function readImageIds(c: Context<AppEnv>): Promise<string[]> {
  const values = (await readForm(c)).getAll('image');
  return [...new Set(values.filter((value) => typeof value === 'string'))];
}

/** Everyone who can write on a project can add pictures to their own message. */
export const imageRoutes = new Hono<AppEnv>();

/** Takes the picture itself as the body, like the upload of a file. */
imageRoutes.post(IMAGES, withProject, async (c) => {
  const name = readFileName(c.req.header('X-File-Name'));
  if (!name) return c.text('This image has no name that can be used.', 422);
  const size = Number(c.req.header('Content-Length'));
  if (!(size > 0)) return c.text('This image is empty.', 422);
  if (size > MAX_IMAGE_SIZE) return c.text('This image is too large. The limit is 5 MB.', 413);
  const contents = await c.req.arrayBuffer();
  const type = imageTypeOf(contents);
  if (!type) return c.text('Use a PNG, JPEG, GIF or WebP image.', 422);
  try {
    const { project, viewer } = c.var;
    const image = await addImage(c.env, viewer, project.id, { name, type }, contents);
    if (!image) return c.text('You added many images today. Please add more tomorrow.', 429);
    return c.json(image, 201);
  } catch (cause) {
    console.error('An image was not stored.', cause);
    return c.text('The image was not stored. The free file storage may be full.', 503);
  }
});

/** Sends a picture of the project in the address, if this viewer can see it. */
export async function sendImage(c: Context<AppEnv>, viewer: Viewer, id: string) {
  const [image] = await findImages(c.env.DB, viewer, c.var.project.id, [id]);
  const contents = image && (await c.env.FILES.get(image.id, 'stream'));
  if (!contents) return c.notFound();
  return c.body(contents, 200, {
    'Content-Type': image.type,
    'Content-Disposition': disposition('inline', image.name),
  });
}

imageRoutes.get(`${IMAGES}/${idParam('imageId')}`, withProject, (c) =>
  sendImage(c, c.var.viewer, c.req.param('imageId')),
);
