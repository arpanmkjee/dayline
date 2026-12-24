import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { readCookie, writeCookie } from './cookies';
import { isReturnPage, RETURN_LIFETIME } from './return-to';
import { findViewer } from './sessions';

/** Everything after this needs a signed-in person. */
export const requireViewer = createMiddleware<AppEnv>(async (c, next) => {
  const token = readCookie(c, 'dayline_session');
  const viewer = token ? await findViewer(c.env, token) : null;
  if (!viewer) {
    if (c.req.method === 'GET' && isReturnPage(c.req.path)) {
      writeCookie(c, 'dayline_return', c.req.path, RETURN_LIFETIME);
    }
    return c.redirect('/sign-in', 303);
  }
  c.set('viewer', viewer);
  await next();
});

/** Everything after this is for the owner and the team. Customers get "not found". */
export const requireAgency = createMiddleware<AppEnv>(async (c, next) => {
  if (c.var.viewer.role !== 'agency') return c.notFound();
  await next();
});

/** Everything after this is for the owner. Everyone else gets "not found". */
export const requireOwner = createMiddleware<AppEnv>(async (c, next) => {
  const { viewer } = c.var;
  if (viewer.role !== 'agency' || !viewer.isOwner) return c.notFound();
  await next();
});
