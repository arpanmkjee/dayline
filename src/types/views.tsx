import type { Offer } from '../home/repository';
import { RemoveForm } from '../plan/views';
import { Field } from '../ui/field';
import { DAYLINE_TYPES, describeType, MAX_TYPE_NAME, type ProjectType } from './types';

const TypeCard = ({ type, isOwn }: { type: ProjectType; isOwn: boolean }) => (
  <article class="card stack-small type-card">
    <h2 dir="auto">{type.name}</h2>
    <p>{describeType(type)}</p>
    <div class="actions">
      <a href={`/projects/new?type=${type.id}`} class="button button-light">
        Choose<span class="visually-hidden"> {type.name}</span>
      </a>
      {isOwn && <RemoveForm action={`/project-types/${type.id}/remove`} title={type.name} />}
    </div>
  </article>
);

/** The first step of a new project. The type fills in the form, and every setting can still change. */
export const TypeChoice = ({ types, offers }: { types: ProjectType[]; offers: Offer[] }) => (
  <>
    <h1>What kind of project is it?</h1>
    <div class="project-grid">
      {DAYLINE_TYPES.map((type) => (
        <TypeCard type={type} isOwn={false} />
      ))}
      {types.map((type) => (
        <TypeCard type={type} isOwn />
      ))}
    </div>
    {offers.length > 0 && (
      <section class="stack-small" aria-labelledby="offers">
        <h2 id="offers">Or start from a standard offer</h2>
        <ul class="rows">
          {offers.map(({ id, name }) => (
            <li class="row">
              <a href={`/projects/new?offer=${id}`}>
                <bdi>{name}</bdi>
              </a>
            </li>
          ))}
        </ul>
      </section>
    )}
    <p class="small">
      You can change every setting later. To add a type of your own, open "Edit project" on a
      project with the settings that you like.
    </p>
  </>
);

interface SaveProps {
  projectId: string;
  name?: string;
  error?: string;
}

/** On the page "Edit project". It keeps the settings that are saved, and not what is typed above. */
export const SaveType = ({ projectId, name, error }: SaveProps) => (
  <details open={error !== undefined}>
    <summary>Save the settings of this project as a type</summary>
    <form method="post" action={`/projects/${projectId}/type`} class="stack-small narrow">
      <p>
        The type keeps the number of days, the hours, the problems, the reminder and the text in
        emails. Save your changes above first. A type with the same name is replaced.
      </p>
      <Field
        label="Name of the type"
        name="typeName"
        value={name}
        error={error}
        maxlength={MAX_TYPE_NAME}
        required
      />
      <div class="actions">
        <button type="submit" class="button button-light">
          Save type
        </button>
      </div>
    </form>
  </details>
);
