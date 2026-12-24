import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { todayIn } from '../projects/days';
import { withProject } from '../projects/middleware';
import { showProject } from '../projects/page';
import { parseRequest, REQUEST_FIELDS } from './form';
import { announceRequest } from './notices';
import { addRequest, removeRequest, setReceived } from './repository';

const REQUESTS = `/projects/${ID}/requests` as const;
const REQUEST = `${REQUESTS}/${idParam('requestId')}` as const;

/** What the agency needs from the customer. Only the agency changes the list. */
export const requestRoutes = new Hono<AppEnv>();

requestRoutes.post(REQUESTS, withProject, async (c) => {
  const { project } = c.var;
  const values = await readFields(c, REQUEST_FIELDS);
  const parsed = parseRequest(values);
  if (!parsed.ok) return showProject(c, { form: 'request', values, errors: parsed.errors });
  const id = await addRequest(c.env.DB, project.id, parsed.value);
  c.executionCtx.waitUntil(
    announceRequest(c.env, new URL(c.req.url).origin, project, { id, ...parsed.value }).catch(
      (cause) => console.error('The email about a request was not sent.', cause),
    ),
  );
  return c.redirect(`/projects/${project.id}?notice=request-added`, 303);
});

requestRoutes.post(`${REQUEST}/received`, withProject, async (c) => {
  const { project } = c.var;
  const received = (await readFields(c, ['received'])).received === 'yes';
  const day = received ? todayIn(c.env.TIME_ZONE) : null;
  const changed = await setReceived(c.env.DB, project.id, c.req.param('requestId'), day);
  const notice = received ? 'request-received' : 'request-open';
  return changed ? c.redirect(`/projects/${project.id}?notice=${notice}`, 303) : c.notFound();
});

requestRoutes.post(`${REQUEST}/remove`, withProject, async (c) => {
  const { project } = c.var;
  const removed = await removeRequest(c.env.DB, project.id, c.req.param('requestId'));
  return removed ? c.redirect(`/projects/${project.id}?notice=request-removed`, 303) : c.notFound();
});
