import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { checkText, type Errors, readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { todayIn } from '../projects/days';
import { withProject } from '../projects/middleware';
import { showInProjects, showProject } from '../projects/page';
import { listReaders } from '../projects/repository';
import type { NoticeKey } from '../ui/notices';
import {
  MAX_COMMENT,
  parseUpdate,
  UPDATE_FIELDS,
  type UpdateField,
  type UpdateValues,
} from './form';
import { announceComment, announceUpdate } from './notices';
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

/** What every reader can use. A comment is the one change that a customer can make. */
export const commentRoutes = new Hono<AppEnv>();

// Emails link here, because an address with a "#" gets lost during sign-in.
commentRoutes.get(UPDATE, withProject, (c) =>
  c.redirect(`/projects/${c.var.project.id}#update-${c.req.param('updateId')}`, 303),
);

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
  const comment = {
    authorRole: viewer.role,
    authorName: viewer.name,
    authorCompany: viewer.role === 'agency' ? c.env.AGENCY_NAME : (project.customer?.name ?? ''),
    body: values.comment,
  };
  const added = await addComment(c.env.DB, project.id, updateId, comment);
  if (!added) return c.notFound();
  const subject = {
    origin: new URL(c.req.url).origin,
    project,
    update: { id: updateId, title: added.updateTitle },
  };
  c.executionCtx.waitUntil(
    announceComment(c.env, subject, { id: added.id, ...comment }).catch((cause) =>
      console.error('The email about a comment was not sent.', cause),
    ),
  );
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
      readers={(await listReaders(c.env.DB, project.id)).map(({ name }) => name)}
      today={todayIn(c.env.TIME_ZONE)}
    />,
    errors ? 422 : 200,
  );
}

/** Emails the customer, and returns the notice that says what happened. */
async function announce(
  c: Context<AppEnv>,
  { body, ...update }: { id: string; title: string; body: string },
): Promise<NoticeKey> {
  const { origin } = new URL(c.req.url);
  try {
    const people = await announceUpdate(c.env, { origin, project: c.var.project, update }, body);
    return people > 0 ? 'update-published' : 'update-published-unseen';
  } catch (cause) {
    console.error('The email about an update was not sent.', cause);
    return 'update-published-no-email';
  }
}

updateRoutes.get(`${UPDATES}/new`, withProject, (c) => showForm(c, { title: '', body: '' }));

updateRoutes.post(UPDATES, withProject, async (c) => {
  const { action, ...values } = await readFields(c, [...UPDATE_FIELDS, 'action']);
  const parsed = parseUpdate(values);
  if (!parsed.ok) return showForm(c, values, undefined, parsed.errors);
  // Only a clear "publish" shows the update to customers.
  const publish = action === 'publish';
  const { project } = c.var;
  const day = publish ? todayIn(c.env.TIME_ZONE) : null;
  const id = await createUpdate(c.env.DB, project.id, parsed.value, day);
  const notice = publish ? await announce(c, { id, ...parsed.value }) : 'draft-saved';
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
  const saved = update.publishedOn ? 'update-saved' : 'draft-saved';
  const notice = publish ? await announce(c, { id: update.id, ...parsed.value }) : saved;
  return c.redirect(`/projects/${project.id}?notice=${notice}`, 303);
});

updateRoutes.post(`${UPDATE}/delete`, withProject, async (c) => {
  const { project } = c.var;
  const deleted = await deleteUpdate(c.env.DB, project.id, c.req.param('updateId'));
  return deleted ? c.redirect(`/projects/${project.id}?notice=update-deleted`, 303) : c.notFound();
});
