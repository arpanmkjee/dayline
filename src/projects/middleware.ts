import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { findVisibleProject } from './repository';

/**
 * Finds the project in the address for this viewer, or answers "not found".
 * Every route below a project uses this, so none can forget the access rule.
 */
export const withProject = createMiddleware<AppEnv>(async (c, next) => {
  const project = await findVisibleProject(c.env.DB, c.var.viewer, c.req.param('id') ?? '');
  if (!project) return c.notFound();
  c.set('project', project);
  await next();
});
