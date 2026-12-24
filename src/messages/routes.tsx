import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { findImages } from '../images/repository';
import { readImageIds } from '../images/routes';
import { readFields } from '../lib/form';
import { ID } from '../lib/id';
import { withProject } from '../projects/middleware';
import { fetchPicture, isVideo, type VideoProvider } from './video';
import { MessageContent } from './views';

export const messageRoutes = new Hono<AppEnv>();

/** Shows a message as its readers will see it, while its author still writes it. */
messageRoutes.post(`/projects/${ID}/preview`, withProject, async (c) => {
  const { project, viewer } = c.var;
  const { body } = await readFields(c, ['body']);
  const images = await findImages(c.env.DB, viewer, project.id, await readImageIds(c));
  return c.html(
    <MessageContent projectPath={`/projects/${project.id}`} message={{ body, images }} />,
  );
});

messageRoutes.get('/videos/:provider/:videoId', async (c) => {
  const { provider, videoId } = c.req.param();
  if (!isVideo(provider, videoId)) return c.notFound();
  const picture = await fetchPicture({ provider: provider as VideoProvider, id: videoId }).catch(
    () => null,
  );
  // The page then shows a plain background behind the play button.
  if (!picture?.body) return c.body(null, 404);
  return c.body(picture.body, 200, {
    'Content-Type': picture.headers.get('Content-Type') as string,
  });
});
