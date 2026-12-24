import type { Viewer } from '../env';
import type { Errors } from '../lib/form';
import { dayOfDate, formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import type { Project } from '../projects/repository';
import { Field } from '../ui/field';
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
}

const UpdateCard = ({ project, update, viewer, failed, isClosed }: CardProps) => {
  const path = `/projects/${project.id}/updates/${update.id}`;
  const isAgency = viewer.role === 'agency';
  const failedHere = failed?.form === `comment-${update.id}` ? failed : undefined;
  return (
    <article class="card stack-small update" id={`update-${update.id}`}>
      <div class="update-meta">
        {update.publishedOn ? (
          <span>{describeDay(project, update.publishedOn)}</span>
        ) : (
          <strong class="pill">Draft, only you see it</strong>
        )}
        {isAgency && !isClosed && (
          <a href={`${path}/edit`}>
            Edit<span class="visually-hidden"> {update.title}</span>
          </a>
        )}
      </div>
      <h3>{update.title}</h3>
      <p class="prose">{update.body}</p>
      {update.comments.length > 0 && (
        <ul class="comments" aria-label="Comments">
          {update.comments.map((comment) => (
            <li class={`comment comment-${comment.authorRole}`}>
              <strong>{comment.authorName}</strong> <span>{comment.authorCompany}</span>
              <p class="prose">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
      {update.publishedOn && !isClosed && (
        <form method="post" action={`${path}/comments`} class="comment-form">
          <Field
            label={isAgency ? 'Write an answer' : 'Ask a question or add a comment'}
            name="comment"
            rows={2}
            maxlength={MAX_COMMENT}
            value={failedHere?.values.comment}
            error={failedHere?.errors.comment}
            required
          />
          <button type="submit" class="button button-light">
            Send
          </button>
        </form>
      )}
    </article>
  );
};

interface ListProps {
  project: Project;
  updates: Update[];
  viewer: Viewer;
  failed?: FailedForm;
  isSample?: boolean;
}

export const UpdateList = ({ project, updates, viewer, failed, isSample = false }: ListProps) => (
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
      />
    ))}
  </section>
);

/** "Lina, Jonas and Omar", or nothing when nobody can see the project. */
const joinNames = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];

interface FormProps {
  project: Project;
  /** The update that is edited, or nothing for a new one. */
  update?: Update;
  values: UpdateValues;
  errors?: Errors<UpdateField>;
  /** The names of the people who get an email when the update is published. */
  readers: string[];
  today: string;
}

export const UpdateForm = ({ project, update, values, errors = {}, readers, today }: FormProps) => {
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
          data-preview
        >
          <Field
            label="What changed?"
            name="title"
            value={values.title}
            error={errors.title}
            maxlength={MAX_TITLE}
            required
          />
          <Field
            label="Tell your customer in a few sentences"
            name="body"
            value={values.body}
            error={errors.body}
            maxlength={MAX_BODY}
            rows={8}
            required
          />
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
            <h3 data-preview-of="title" data-empty="Your title">
              {values.title || 'Your title'}
            </h3>
            <p class="prose" data-preview-of="body" data-empty="Your text">
              {values.body || 'Your text'}
            </p>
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
      <script type="module" src="/preview.js" />
    </>
  );
};
