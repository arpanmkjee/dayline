import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { emptyTrash } from '../files/trash';
import type { Image } from '../images/repository';
import { findImages, setImages } from '../images/repository';
import { readImageIds } from '../images/routes';
import { type Errors, readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { checkMessage } from '../messages/form';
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
  type UpdateInput,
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
  const images = await findImages(c.env.DB, viewer, project.id, await readImageIds(c));
  const error = checkMessage(values.comment, images, 'a comment', MAX_COMMENT);
  if (error) {
    return showProject(c, {
      images,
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
  const ids = images.map(({ id }) => id);
  await setImages(c.env.DB, viewer, project.id, { commentId: added.id }, ids);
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
  images: Image[],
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
      images={images}
      errors={errors}
      readers={(await listReaders(c.env.DB, project.id)).map(({ name }) => name)}
      today={todayIn(c.env.TIME_ZONE)}
    />,
    errors ? 422 : 200,
  );
}

/** The pictures that the form sent, as far as they exist. */
const readImages = async (c: Context<AppEnv>) =>
  findImages(c.env.DB, c.var.viewer, c.var.project.id, await readImageIds(c));

async function saveImages(c: Context<AppEnv>, updateId: string, images: Image[]) {
  const ids = images.map(({ id }) => id);
  await setImages(c.env.DB, c.var.viewer, c.var.project.id, { updateId }, ids);
  c.executionCtx.waitUntil(emptyTrash(c.env));
}

/** Emails the customer, and returns the notice that says what happened. */
async function announce(
  c: Context<AppEnv>,
  { body, authorName, ...update }: UpdateInput & { id: string; authorName: string },
): Promise<NoticeKey> {
  const { origin } = new URL(c.req.url);
  try {
    const people = await announceUpdate(
      c.env,
      { origin, project: c.var.project, update },
      { body, authorName },
    );
    return people > 0 ? 'update-published' : 'update-published-unseen';
  } catch (cause) {
    console.error('The email about an update was not sent.', cause);
    return 'update-published-no-email';
  }
}

updateRoutes.get(`${UPDATES}/new`, withProject, (c) => showForm(c, { title: '', body: '' }, []));

updateRoutes.post(UPDATES, withProject, async (c) => {
  const { action, ...values } = await readFields(c, [...UPDATE_FIELDS, 'action']);
  const images = await readImages(c);
  const parsed = parseUpdate(values, images);
  if (!parsed.ok) return showForm(c, values, images, undefined, parsed.errors);
  // Only a clear "publish" shows the update to customers.
  const publish = action === 'publish';
  const { project, viewer } = c.var;
  const day = publish ? todayIn(c.env.TIME_ZONE) : null;
  const id = await createUpdate(c.env.DB, project.id, parsed.value, day, viewer.name);
  await saveImages(c, id, images);
  const notice = publish
    ? await announce(c, { id, authorName: viewer.name, ...parsed.value })
    : 'draft-saved';
  return c.redirect(`/projects/${project.id}?notice=${notice}`, 303);
});

updateRoutes.get(`${UPDATE}/edit`, withProject, async (c) => {
  const update = await findUpdate(c.env.DB, c.var.project.id, c.req.param('updateId'));
  if (!update) return c.notFound();
  return showForm(c, { title: update.title, body: update.body }, update.images, update);
});

updateRoutes.post(`${UPDATE}/edit`, withProject, async (c) => {
  const { project } = c.var;
  const update = await findUpdate(c.env.DB, project.id, c.req.param('updateId'));
  if (!update) return c.notFound();
  const { action, ...values } = await readFields(c, [...UPDATE_FIELDS, 'action']);
  const images = await readImages(c);
  const parsed = parseUpdate(values, images);
  if (!parsed.ok) return showForm(c, values, images, update, parsed.errors);
  const publish = !update.publishedOn && action === 'publish';
  const day = publish ? todayIn(c.env.TIME_ZONE) : null;
  if (!(await saveUpdate(c.env.DB, project.id, update.id, parsed.value, day))) return c.notFound();
  await saveImages(c, update.id, images);
  const authorName = update.authorName || c.var.viewer.name;
  const saved = update.publishedOn ? 'update-saved' : 'draft-saved';
  const notice = publish
    ? await announce(c, { id: update.id, authorName, ...parsed.value })
    : saved;
  return c.redirect(`/projects/${project.id}?notice=${notice}`, 303);
});

updateRoutes.post(`${UPDATE}/delete`, withProject, async (c) => {
  const { project } = c.var;
  const deleted = await deleteUpdate(c.env.DB, project.id, c.req.param('updateId'));
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return deleted ? c.redirect(`/projects/${project.id}?notice=update-deleted`, 303) : c.notFound();
});
