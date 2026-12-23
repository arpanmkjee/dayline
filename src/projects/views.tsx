import type { CustomerName } from '../customers/repository';
import type { Errors } from '../lib/form';
import { Field } from '../ui/field';
import { describePosition } from './days';
import { MAX_DAYS, type ProjectField, type ProjectValues } from './form';
import { LineOfDays, MiniLine } from './line-of-days';
import type { ProjectWithCustomers } from './repository';

const audience = ({ customerNames }: ProjectWithCustomers) =>
  customerNames.join(', ') || 'No customer yet';

interface ListProps {
  projects: ProjectWithCustomers[];
  today: string;
  isAgency: boolean;
}

export const ProjectList = ({ projects, today, isAgency }: ListProps) => (
  <>
    <div class="heading-row">
      <h1>{isAgency ? 'All projects' : 'Your projects'}</h1>
      {isAgency && (
        <a href="/projects/new" class="button">
          New project
        </a>
      )}
    </div>
    {projects.length === 0 && (
      <p class="card">
        {isAgency
          ? 'There are no projects yet. Add the first one.'
          : 'There are no projects here yet. You see a project as soon as it is opened to you.'}
      </p>
    )}
    <div class="project-grid">
      {projects.map((project) => (
        <article class="card project-card">
          <div class="card-meta">
            {isAgency && <span>{audience(project)}</span>}
            <span>{describePosition(project.startDate, project.dayCount, today)}</span>
          </div>
          <h2>{project.name}</h2>
          <MiniLine {...project} today={today} />
          <p>{project.summary}</p>
          <a href={`/projects/${project.id}`} class="button button-light">
            Open project<span class="visually-hidden"> {project.name}</span>
          </a>
        </article>
      ))}
    </div>
  </>
);

interface DetailProps {
  project: ProjectWithCustomers;
  today: string;
  isAgency: boolean;
}

export const ProjectDetail = ({ project, today, isAgency }: DetailProps) => (
  <>
    <div class="project-head">
      <a href="/projects">All projects</a>
      <div class="heading-row">
        <h1>{project.name}</h1>
        <strong class="position">
          {describePosition(project.startDate, project.dayCount, today)}
        </strong>
      </div>
      <p class="lead">{project.summary}</p>
    </div>
    <LineOfDays {...project} today={today} />
    {isAgency && (
      <div class="heading-row">
        <p>
          Who can see this project: <strong>{audience(project)}</strong>.{' '}
          <a href="/customers">Change access</a>
        </p>
        <a href={`/projects/${project.id}/edit`} class="button button-light">
          Edit project
        </a>
      </div>
    )}
  </>
);

interface FormProps {
  /** The project that is edited, or nothing for a new project. */
  projectId?: string;
  /** The customers to choose from, for a new project. */
  customers?: CustomerName[];
  values: ProjectValues;
  errors?: Errors<ProjectField>;
}

export const ProjectForm = ({ projectId, customers, values, errors = {} }: FormProps) => {
  const back = projectId ? `/projects/${projectId}` : '/projects';
  return (
    <>
      <h1>{projectId ? 'Edit project' : 'New project'}</h1>
      <form
        method="post"
        action={projectId ? `/projects/${projectId}/edit` : '/projects'}
        class="card form-grid"
      >
        <Field
          label="Project name"
          name="name"
          value={values.name}
          error={errors.name}
          maxlength={90}
          required
        />
        {customers && (
          <Field label="Customer" name="customer" error={errors.customer}>
            <option value="">Choose later</option>
            {customers.map(({ id, name }) => (
              <option value={id} selected={id === values.customer}>
                {name}
              </option>
            ))}
          </Field>
        )}
        <Field
          label="First day"
          name="start"
          type="date"
          value={values.start}
          error={errors.start}
          required
        />
        <Field
          label="Number of days"
          name="days"
          type="number"
          value={values.days}
          error={errors.days}
          min={1}
          max={MAX_DAYS}
          required
        />
        <Field
          label="Short summary for your customer"
          name="summary"
          value={values.summary}
          error={errors.summary}
          maxlength={300}
          rows={3}
          required
        />
        <div class="actions">
          <button type="submit" class="button">
            {projectId ? 'Save project' : 'Add project'}
          </button>
          <a href={back}>Cancel</a>
        </div>
      </form>
    </>
  );
};
