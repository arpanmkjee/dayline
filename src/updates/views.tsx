import type { Viewer } from '../env';
import type { Image } from '../images/repository';
import type { Errors } from '../lib/form';
import { Editor, MessageContent, MessageScripts } from '../messages/views';
import { dayOfDate, formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import type { Project } from '../projects/repository';
import { Field } from '../ui/field';
import { joinNames } from '../ui/names';
import { MAX_BODY, MAX_COMMENT, MAX_TITLE, type UpdateField, type UpdateValues } from './form';
import type { Update } from './repository';

export function describeDay(project: Project, date: string): string {
  const day = dayOfDate(project.startDate, date);
  const inProject = day >= 1 && day <= project.dayCount;
  return inProject ? `Day ${day}, ${formatDate(date)}` : formatDate(date);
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
}

const UpdateCard = (props: CardProps) => {
  const { project, update, viewer, failed, isClosed, sharedPath, isOpen } = props;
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
                {describeDay(project, update.publishedOn)}
                {update.authorName && `, by ${update.authorName}`}
                {count > 0 && `, ${count === 1 ? '1 comment' : `${count} comments`}`}
              </span>
            ) : (
              <strong class="pill">Draft, hidden from your customer</strong>
            )}
          </span>
          <h3>{update.title}</h3>
        </summary>
        <div class="update-body" id={`update-${update.id}`}>
          <MessageContent {...contentPaths} message={update} />
          {isAgency && !isClosed && (
            <a href={`${path}/edit`}>
              Edit<span class="visually-hidden"> {update.title}</span>
            </a>
          )}
          {count > 0 && (
            <ul class="comments" aria-label="Comments">
              {update.comments.map((comment) => (
                <li class={`comment comment-${comment.authorRole}`}>
                  <strong>{comment.authorName}</strong> <span>{comment.authorCompany}</span>
                  <MessageContent {...contentPaths} message={comment} />
                </li>
              ))}
            </ul>
          )}
          {sharedPath && !isClosed && (
            <a href={path} class="button button-light">
              Sign in to comment<span class="visually-hidden"> on {update.title}</span>
            </a>
          )}
          {update.publishedOn && !isClosed && !sharedPath && (
            <details class="ask" open={failedHere !== undefined}>
              <summary class="button button-light">
                {isAgency ? 'Write an answer' : 'Ask a question'}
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
                  label={isAgency ? 'Your answer' : 'Your question or comment'}
                  name="comment"
                  rows={3}
                  maxlength={MAX_COMMENT}
                  value={failedHere?.values.comment}
                  error={failedHere?.errors.comment}
                />
                <button type="submit" class="button">
                  Send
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
}

export const UpdateList = ({
  project,
  updates,
  viewer,
  failed,
  isSample = false,
  sharedPath,
}: ListProps) => (
  <section class="stack" aria-labelledby="updates">
    <div class="heading-row">
      <h2 id="updates">Updates</h2>
      {viewer.role === 'agency' && !project.archivedOn && (
        <a href={`/projects/${project.id}/updates/new`} class="button">
          Write an update
        </a>
      )}
    </div>
    {isSample && <p>In your own projects, clients can ask a question under each update.</p>}
    {updates.length === 0 && (
      <p class="card">There are no updates yet. The first one appears here.</p>
    )}
    {updates.map((update) => (
      <UpdateCard
        project={project}
        update={update}
        viewer={viewer}
        failed={failed}
        isClosed={isSample || project.archivedOn !== null}
        sharedPath={sharedPath}
        isOpen={!update.publishedOn || update === updates.find(({ publishedOn }) => publishedOn)}
      />
    ))}
    <script type="module" src="/open.js" />
    <MessageScripts canWrite={!isSample && !sharedPath && !project.archivedOn} />
  </section>
);

interface FormProps {
  project: Project;
  /** The update that is edited, or nothing for a new one. */
  update?: Update;
  values: UpdateValues;
  images: Image[];
  errors?: Errors<UpdateField>;
  /** The names of the people who get an email when the update is published. */
  readers: string[];
  today: string;
}

export const UpdateForm = (props: FormProps) => {
  const { project, update, values, images, errors = {}, readers, today } = props;
  const projectPath = `/projects/${project.id}`;
  const path = update ? `${projectPath}/updates/${update.id}` : undefined;
  const isPublished = Boolean(update?.publishedOn);
  return (
    <>
      <div class="project-head">
        <a href={projectPath}>Back to {project.name}</a>
        <h1>{update ? 'Edit update' : 'Write an update'}</h1>
      </div>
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
          {!isPublished && (
            <p>
              {readers.length > 0
                ? `When you publish, ${joinNames(readers)} ${readers.length > 1 ? 'get' : 'gets'} an email with ${project.emailText ? 'the text of' : 'a link to'} this update.`
                : 'No customer can see this project yet, so nobody can read this update.'}
            </p>
          )}
          <div class="actions">
            <button type="submit" name="action" value="publish" class="button">
              {isPublished
                ? 'Save update'
                : readers.length > 0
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
            <span>{describeDay(project, update?.publishedOn ?? today)}</span>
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
