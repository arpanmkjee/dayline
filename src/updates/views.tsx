import { DraftForm, type DraftState } from '../drafts/views';
import type { Viewer } from '../env';
import { en, useWords, type Words } from '../i18n';
import type { Image } from '../images/repository';
import type { Errors } from '../lib/form';
import { Editor, MessageContent, MessageScripts } from '../messages/views';
import { UNSEEN } from '../plan/views';
import { dayOfDate, formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import type { Project, Reader } from '../projects/repository';
import { Field } from '../ui/field';
import { joinNames } from '../ui/names';
import { MAX_BODY, MAX_COMMENT, MAX_TITLE, type UpdateField, type UpdateValues } from './form';
import { HoursUsed } from './hours';
import type { Update } from './repository';

/** The day of the project, if it counts its days, and the date. */
export function describeDay(
  { startDate, dayCount }: Project,
  date: string,
  today: string,
  t: Words = en,
): string {
  const day = dayOfDate(startDate, date);
  const text = formatDate(date, t, today);
  return dayCount !== null && day >= 1 && day <= dayCount
    ? `${t.days.day(day)}${t.comma}${text}`
    : text;
}

interface CardProps {
  project: Project;
  update: Update;
  viewer: Viewer;
  failed?: FailedForm;
  /** Nobody can write here. */
  isClosed: boolean;
  /** The address of the public link, for a visitor who uses it. */
  sharedPath?: string;
  isOpen: boolean;
  today: string;
}

const UpdateCard = (props: CardProps) => {
  const t = useWords();
  const { project, update, viewer, failed, isClosed, sharedPath, isOpen, today } = props;
  const path = `/projects/${project.id}/updates/${update.id}`;
  const contentPaths = sharedPath
    ? { projectPath: sharedPath, videoPath: `${sharedPath}/videos` }
    : { projectPath: `/projects/${project.id}` };
  const isAgency = viewer.role === 'agency';
  const failedHere = failed?.form === `comment-${update.id}` ? failed : undefined;
  const count = update.comments.length;
  return (
    <article class="update">
      <details open={isOpen || failedHere !== undefined}>
        <summary>
          <span class="update-meta">
            {update.publishedOn ? (
              <span>
                {describeDay(project, update.publishedOn, today, t)}
                {update.authorName && `${t.comma}${t.updates.by(update.authorName)}`}
                {count > 0 && `${t.comma}${t.updates.commentCount(count)}`}
              </span>
            ) : (
              <strong class="pill">Draft, hidden from your customer</strong>
            )}
          </span>
          <h3 dir="auto">{update.title}</h3>
        </summary>
        <div class="update-body" id={`update-${update.id}`}>
          <MessageContent {...contentPaths} message={update} />
          {isAgency && !isClosed && (
            <a href={`${path}/edit`}>
              Edit<span class="visually-hidden"> {update.title}</span>
            </a>
          )}
          {count > 0 && (
            <ul class="comments" aria-label={t.updates.comments}>
              {update.comments.map((comment) => (
                <li class={`comment comment-${comment.authorRole}`}>
                  <strong>{comment.authorName}</strong> <bdi>{comment.authorCompany}</bdi>
                  <MessageContent {...contentPaths} message={comment} />
                </li>
              ))}
            </ul>
          )}
          {sharedPath && !isClosed && (
            <a href={path} class="button button-light">
              {t.updates.signIn}
              <span class="visually-hidden">: {update.title}</span>
            </a>
          )}
          {update.publishedOn && !isClosed && !sharedPath && (
            <details class="ask" open={failedHere !== undefined}>
              <summary class="button button-light">
                {isAgency ? 'Write an answer' : t.updates.question}
              </summary>
              <form
                method="post"
                action={`${path}/comments`}
                class="comment-form"
                id={`ask-${update.id}`}
              >
                <Editor
                  projectPath={contentPaths.projectPath}
                  images={failedHere?.images}
                  label={isAgency ? 'Your answer' : t.updates.ask}
                  name="comment"
                  rows={3}
                  maxlength={MAX_COMMENT}
                  value={failedHere?.values.comment}
                  error={failedHere?.errors.comment}
                />
                <button type="submit" class="button">
                  {t.updates.send}
                </button>
              </form>
            </details>
          )}
        </div>
      </details>
    </article>
  );
};

interface ListProps {
  project: Project;
  updates: Update[];
  viewer: Viewer;
  failed?: FailedForm;
  isSample?: boolean;
  sharedPath?: string;
  today: string;
}

/**
 * A customer sees no empty list: the top of the page says that the first update
 * comes soon. Agreed hours are worth showing before the first one is used.
 */
export const hasNews = ({
  project,
  updates,
  viewer,
}: Pick<ListProps, 'project' | 'updates' | 'viewer'>) =>
  viewer.role === 'agency' ||
  updates.length > 0 ||
  (project.showHours && project.agreedHours !== null);

/** The older ones open with a click, so that a long project keeps a short page. */
const SHOWN = 5;

export const UpdateList = ({
  project,
  updates,
  viewer,
  failed,
  isSample = false,
  sharedPath,
  today,
}: ListProps) => {
  const t = useWords();
  if (!hasNews({ project, updates, viewer })) return null;
  const newest = updates.find(({ publishedOn }) => publishedOn);
  const older = updates.slice(SHOWN);
  const card = (update: Update) => (
    <UpdateCard
      project={project}
      update={update}
      viewer={viewer}
      failed={failed}
      isClosed={isSample || project.archivedOn !== null}
      sharedPath={sharedPath}
      today={today}
      isOpen={!update.publishedOn || update === newest}
    />
  );
  return (
    <section class="stack" aria-labelledby="updates">
      <div class="heading-row">
        <h2 id="updates">{t.updates.title}</h2>
        {viewer.role === 'agency' && !project.archivedOn && (
          <a href={`/projects/${project.id}/updates/new`} class="button">
            Write an update
          </a>
        )}
      </div>
      {isSample && <p>In your own projects, clients can ask a question under each update.</p>}
      <HoursUsed
        project={project}
        updates={updates}
        isShared={sharedPath !== undefined}
        today={today}
      />
      {updates.length === 0 && viewer.role === 'agency' && (
        <p class="card">There are no updates yet. {UNSEEN}</p>
      )}
      {updates.slice(0, SHOWN).map(card)}
      {older.length > 0 && (
        <details class="older" open={older.some(({ id }) => failed?.form === `comment-${id}`)}>
          <summary>{t.updates.older(older.length)}</summary>
          {older.map(card)}
        </details>
      )}
    </section>
  );
};

interface FormProps {
  project: Project;
  /** The update that is edited, or nothing for a new one. */
  update?: Update;
  values: UpdateValues;
  images: Image[];
  errors?: Errors<UpdateField>;
  /** Only after somebody asked for a draft. */
  draft?: DraftState;
  /** The people at the customer. */
  readers: Reader[];
  today: string;
}

export const UpdateForm = (props: FormProps) => {
  const { project, update, values, images, errors = {}, draft, readers, today } = props;
  const now = readers.filter(({ emails }) => emails.updates).map(({ name }) => name);
  const quiet = readers.filter(({ emails }) => !emails.updates).map(({ name }) => name);
  const projectPath = `/projects/${project.id}`;
  const path = update ? `${projectPath}/updates/${update.id}` : undefined;
  const isPublished = Boolean(update?.publishedOn);
  return (
    <>
      <div class="project-head">
        <a href={projectPath}>Back to {project.name}</a>
        <h1>{update ? 'Edit update' : 'Write an update'}</h1>
      </div>
      {!update && <DraftForm project={project} state={draft} />}
      <div class="columns">
        <form
          method="post"
          action={path ? `${path}/edit` : `${projectPath}/updates`}
          class="stack"
          data-preview={`${projectPath}/preview`}
        >
          <Field
            label="What changed?"
            name="title"
            value={values.title}
            error={errors.title}
            maxlength={MAX_TITLE}
            required
          />
          <Editor
            projectPath={projectPath}
            images={images}
            label="Tell your customer in a few sentences"
            name="body"
            value={values.body}
            error={errors.body}
            maxlength={MAX_BODY}
            rows={8}
          />
          <p class="small">
            Paste a YouTube or Loom link on its own line, and your customer can play the video on
            the page.
          </p>
          {project.showHours && (
            <Field
              label="Hours (optional)"
              name="hours"
              value={values.hours}
              error={errors.hours}
              inputmode="decimal"
              maxlength={7}
            />
          )}
          {!isPublished && (
            <p>
              {now.length > 0 &&
                `When you publish, ${joinNames(now)} ${now.length > 1 ? 'get' : 'gets'} an email with ${project.emailText ? 'the text of' : 'a link to'} this update. `}
              {quiet.length > 0 && `${joinNames(quiet)} chose no email about updates.`}
              {readers.length === 0 &&
                'No customer can see this project yet, so nobody can read this update.'}
            </p>
          )}
          <div class="actions">
            <button type="submit" name="action" value="publish" class="button">
              {isPublished
                ? 'Save update'
                : now.length > 0
                  ? 'Publish and email customer'
                  : 'Publish'}
            </button>
            {!isPublished && (
              <button type="submit" name="action" value="draft" class="button button-light">
                Save draft
              </button>
            )}
          </div>
        </form>
        <section class="card card-tint stack preview" aria-labelledby="preview">
          <h2 id="preview">Your customer sees</h2>
          <div class="card stack-small">
            <span>{describeDay(project, update?.publishedOn ?? today, today)}</span>
            <h3 data-preview-title data-empty="Your title">
              {values.title || 'Your title'}
            </h3>
            <div data-preview-body>
              <MessageContent projectPath={projectPath} message={{ body: values.body, images }} />
            </div>
          </div>
        </section>
      </div>
      {path && (
        <details>
          <summary>Delete this update</summary>
          <form method="post" action={`${path}/delete`} class="stack-small">
            <p>The update and its comments are deleted for everyone. You cannot undo this.</p>
            <button type="submit" class="button button-danger">
              Yes, delete the update
            </button>
          </form>
        </details>
      )}
      <MessageScripts canWrite />
      <script type="module" src="/preview.js" />
    </>
  );
};
