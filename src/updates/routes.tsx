import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { checkText, type Errors, readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { todayIn } from '../projects/days';
import { withProject } from '../projects/middleware';
import { showInProjects, showProject } from '../projects/page';
import { listReaders } from '../projects/repository';
import {
  MAX_COMMENT,
  parseUpdate,
  UPDATE_FIELDS,
  type UpdateField,
  type UpdateValues,
} from './form';
import {
  addComment,
  createUpdate,
  deleteUpdate,
  findUpdate,
  saveUpdate,
  type Update,
} from './repository';
import { UpdateForm } from './views';

const UPDATES = `/projects/${ID}/updates` as const;
const UPDATE = `${UPDATES}/${idParam('updateId')}` as const;

/** The one change that a customer can make. */
export const commentRoutes = new Hono<AppEnv>();

commentRoutes.post(`${UPDATE}/comments`, withProject, async (c) => {
  const { project, viewer } = c.var;
  const updateId = c.req.param('updateId');
  const values = await readFields(c, ['comment']);
  const error = checkText(values.comment, 'a comment', MAX_COMMENT);
  if (error) {
    return showProject(c, {
      form: `comment-${updateId}`,
      values,
      errors: { comment: error },
    });
  }
  const added = await addComment(c.env.DB, project.id, updateId, {
    authorRole: viewer.role,
    authorName: viewer.name,
    authorCompany: viewer.role === 'agency' ? c.env.AGENCY_NAME : (project.customer?.name ?? ''),
    body: values.comment,
  });
  if (!added) return c.notFound();
  return c.redirect(`/projects/${project.id}#update-${updateId}`, 303);
});

/** Changes to updates, for the agency only. */
export const updateRoutes = new Hono<AppEnv>();

async function showForm(
  c: Context<AppEnv>,
  values: UpdateValues,
  update?: Update,
  errors?: Errors<UpdateField>,
) {
  const { project } = c.var;
  return showInProjects(
    c,
    update ? 'Edit update' : 'Write an update',
    <UpdateForm
      project={project}
      update={update}
      values={values}
      errors={errors}
      readers={await listReaders(c.env.DB, project.id)}
      today={todayIn(c.env.TIME_ZONE)}
    />,
    errors ? 422 : 200,
  );
}

updateRoutes.get(`${UPDATES}/new`, withProject, (c) => showForm(c, { title: '', body: '' }));

updateRoutes.post(UPDATES, withProject, async (c) => {
  const { action, ...values } = await readFields(c, [...UPDATE_FIELDS, 'action']);
  const parsed = parseUpdate(values);
  if (!parsed.ok) return showForm(c, values, undefined, parsed.errors);
  // Only a clear "publish" shows the update to customers.
  const publish = action === 'publish';
  const { project } = c.var;
  await createUpdate(c.env.DB, project.id, parsed.value, publish ? todayIn(c.env.TIME_ZONE) : null);
  const notice = publish ? 'update-published' : 'draft-saved';
  return c.redirect(`/projects/${project.id}?notice=${notice}`, 303);
});

updateRoutes.get(`${UPDATE}/edit`, withProject, async (c) => {
  const update = await findUpdate(c.env.DB, c.var.project.id, c.req.param('updateId'));
  return update ? showForm(c, { title: update.title, body: update.body }, update) : c.notFound();
});

updateRoutes.post(`${UPDATE}/edit`, withProject, async (c) => {
  const { project } = c.var;
  const update = await findUpdate(c.env.DB, project.id, c.req.param('updateId'));
  if (!update) return c.notFound();
  const { action, ...values } = await readFields(c, [...UPDATE_FIELDS, 'action']);
  const parsed = parseUpdate(values);
  if (!parsed.ok) return showForm(c, values, update, parsed.errors);
  const publish = !update.publishedOn && action === 'publish';
  const day = publish ? todayIn(c.env.TIME_ZONE) : null;
  if (!(await saveUpdate(c.env.DB, project.id, update.id, parsed.value, day))) return c.notFound();
  const notice = publish ? 'update-published' : update.publishedOn ? 'update-saved' : 'draft-saved';
  return c.redirect(`/projects/${project.id}?notice=${notice}`, 303);
});

updateRoutes.post(`${UPDATE}/delete`, withProject, async (c) => {
  const { project } = c.var;
  const deleted = await deleteUpdate(c.env.DB, project.id, c.req.param('updateId'));
  return deleted ? c.redirect(`/projects/${project.id}?notice=update-deleted`, 303) : c.notFound();
});
