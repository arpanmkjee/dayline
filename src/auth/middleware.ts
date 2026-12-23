import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { readCookie } from './cookies';
import { findViewer } from './sessions';

/** Everything after this needs a signed-in person. */
export const requireViewer = createMiddleware<AppEnv>(async (c, next) => {
  const token = readCookie(c, 'dayline_session');
  const viewer = token ? await findViewer(c.env, token) : null;
  if (!viewer) return c.redirect('/sign-in', 303);
  c.set('viewer', viewer);
  await next();
});

/** Everything after this is for the agency. Customers get "not found". */
export const requireAgency = createMiddleware<AppEnv>(async (c, next) => {
  if (c.var.viewer.role !== 'agency') return c.notFound();
  await next();
});
