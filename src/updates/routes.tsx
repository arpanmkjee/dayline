import { type Context, Hono } from 'hono';
import { draftFor } from '../drafts/draft';
import { type DraftState, hasSource, MAX_NOTE } from '../drafts/views';
import { DRAFT_LANGUAGES, type DraftLanguage } from '../drafts/writer';
import type { AppEnv } from '../env';
import { emptyTrash } from '../files/trash';
import { wordsFor } from '../i18n';
import type { Image } from '../images/repository';
import { findImages, setImages } from '../images/repository';
import { readImageIds } from '../images/routes';
import { checkText, type Errors, readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { checkComment } from '../messages/form';
import { todayIn } from '../projects/days';
import { withProject } from '../projects/middleware';
import { showInProjects, showProject } from '../projects/page';
import { listReaders } from '../projects/repository';
import type { NoticeKey } from '../ui/notices';
import { postComment } from './comment';
import {
  MAX_COMMENT,
  parseUpdate,
  UPDATE_FIELDS,
  type UpdateField,
  type UpdateValues,
} from './form';
import { announceUpdate } from './notices';
import {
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

/** What every reader can use. A customer can also approve, see approvals/routes.tsx. */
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
  const error = checkComment(values.comment, images, MAX_COMMENT, wordsFor(viewer.language));
  if (error) {
    return showProject(c, {
      images,
      form: `comment-${updateId}`,
      values,
      errors: { comment: error },
    });
  }
  const comment = { updateId, body: values.comment };
  const added = await postComment(c.env, viewer, project, comment);
  if (!added) return c.notFound();
  const ids = images.map(({ id }) => id);
  await setImages(c.env.DB, viewer, project.id, { commentId: added.id }, ids);
  c.executionCtx.waitUntil(added.announce(new URL(c.req.url).origin));
  return c.redirect(`/projects/${project.id}#update-${updateId}`, 303);
});

const EMPTY: UpdateValues = { title: '', body: '', hours: '' };

/** Changes to updates, for the agency only. */
export const updateRoutes = new Hono<AppEnv>();

async function showForm(
  c: Context<AppEnv>,
  values: UpdateValues,
  images: Image[],
  update?: Update,
  errors?: Errors<UpdateField>,
  draft?: DraftState,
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
      draft={draft}
      readers={await listReaders(c.env.DB, project.id)}
      today={todayIn(c.env.TIME_ZONE)}
    />,
    errors || draft?.error ? 422 : 200,
  );
}

const valuesOf = ({ title, body, hours }: Update): UpdateValues => ({
  title,
  body,
  hours: String(hours ?? ''),
});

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
    const readers = await announceUpdate(
      c.env,
      { origin, project: c.var.project, update },
      { body, authorName },
    );
    if (readers.length === 0) return 'update-published-unseen';
    return readers.some(({ emails }) => emails.updates)
      ? 'update-published'
      : 'update-published-quiet';
  } catch (cause) {
    console.error('The email about an update was not sent.', cause);
    return 'update-published-no-email';
  }
}

updateRoutes.get(`${UPDATES}/new`, withProject, (c) => showForm(c, EMPTY, []));

// Fills the form with a draft. It saves and publishes nothing.
updateRoutes.post(`${UPDATES}/draft`, withProject, async (c) => {
  const { project } = c.var;
  const { note, language: chosen } = await readFields(c, ['note', 'language']);
  const language = Object.hasOwn(DRAFT_LANGUAGES, chosen) ? (chosen as DraftLanguage) : 'en';
  const state = { note, language };
  const error = note || !hasSource(project) ? checkText(note, 'a short note', MAX_NOTE) : undefined;
  if (error) return showForm(c, EMPTY, [], undefined, undefined, { ...state, error });
  const { draft, closed } = await draftFor(c.env, project, note, language);
  const messages = [
    closed.includes('GitHub') &&
      `Dayline cannot read ${project.repository}. Check its name, and the GitHub token for a private repository.`,
    closed.includes('Linear') &&
      'Dayline cannot read the Linear project. Check its address, and the key LINEAR_API_KEY.',
    !draft &&
      closed.length === 0 &&
      'There is no new work since your last update. Type a short note.',
    draft?.isWritten && 'The draft is below. Check it, then publish it.',
    draft &&
      !draft.isWritten &&
      'The writer is not available now, so this is your own text. You can still change and publish it.',
  ];
  const message = messages.filter(Boolean).join(' ');
  const values = draft ? { ...EMPTY, title: draft.title, body: draft.body } : EMPTY;
  return showForm(c, values, [], undefined, undefined, { ...state, message });
});

updateRoutes.post(UPDATES, withProject, async (c) => {
  const { action, ...values } = await readFields(c, [...UPDATE_FIELDS, 'action']);
  if (!c.var.project.showHours) values.hours = '';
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
  return showForm(c, valuesOf(update), update.images, update);
});

updateRoutes.post(`${UPDATE}/edit`, withProject, async (c) => {
  const { project } = c.var;
  const update = await findUpdate(c.env.DB, project.id, c.req.param('updateId'));
  if (!update) return c.notFound();
  const { action, ...values } = await readFields(c, [...UPDATE_FIELDS, 'action']);
  // Without the switch the form has no hours, and saving must not delete them.
  if (!project.showHours) values.hours = valuesOf(update).hours;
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
