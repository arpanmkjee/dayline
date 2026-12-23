import type { CustomerName } from '../customers/repository';
import type { Viewer } from '../env';
import type { Errors } from '../lib/form';
import type { Plan } from '../plan/repository';
import { Features, KeyDates, Links } from '../plan/views';
import { Field } from '../ui/field';
import type { Update } from '../updates/repository';
import { UpdateList } from '../updates/views';
import { describePosition, formatDate } from './days';
import type { FailedForm } from './failed-form';
import { MAX_DAYS, type ProjectField, type ProjectValues } from './form';
import { LineOfDays, MiniLine } from './line-of-days';
import type { CardDetails, ProjectWithCustomers } from './repository';

const audience = ({ customerNames }: ProjectWithCustomers) =>
  customerNames.join(', ') || 'No customer yet';

interface CardProps {
  project: ProjectWithCustomers;
  details?: CardDetails;
  today: string;
  isAgency: boolean;
}

const ProjectCard = ({ project, details, today, isAgency }: CardProps) => (
  <article class="card project-card">
    <div class="card-meta">
      {isAgency && <span>{audience(project)}</span>}
      <span>{describePosition(project.startDate, project.dayCount, today)}</span>
    </div>
    <h2>{project.name}</h2>
    <MiniLine {...project} today={today} />
    <p class="latest">
      Latest update
      <strong>{details?.latestUpdate ?? 'No updates yet'}</strong>
    </p>
    <div class="card-foot">
      <span>
        {details?.nextDate ? (
          <>
            Next:{' '}
            <strong>
              {details.nextDate.title}, {formatDate(details.nextDate.date)}
            </strong>
          </>
        ) : (
          'No dates left'
        )}
      </span>
      <a href={`/projects/${project.id}`} class="button button-light">
        Open project<span class="visually-hidden"> {project.name}</span>
      </a>
    </div>
  </article>
);

interface ListProps {
  projects: ProjectWithCustomers[];
  details: Map<string, CardDetails>;
  today: string;
  isAgency: boolean;
}

export const ProjectList = ({ projects, details, today, isAgency }: ListProps) => (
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
        <ProjectCard
          project={project}
          details={details.get(project.id)}
          today={today}
          isAgency={isAgency}
        />
      ))}
    </div>
  </>
);

interface DetailProps {
  project: ProjectWithCustomers;
  plan: Plan;
  updates: Update[];
  viewer: Viewer;
  today: string;
  pickedDay: number | null;
  failed?: FailedForm;
}

export const ProjectDetail = (props: DetailProps) => {
  const { project, plan, updates, viewer, today, pickedDay, failed } = props;
  const isAgency = viewer.role === 'agency';
  const planProps = { projectPath: `/projects/${project.id}`, plan, today, isAgency, failed };
  return (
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
      <LineOfDays
        {...project}
        today={today}
        milestones={plan.milestones}
        updates={updates}
        picked={pickedDay}
      />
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
      <div class="columns">
        <UpdateList project={project} updates={updates} viewer={viewer} failed={failed} />
        <aside class="stack" aria-label="What we agreed">
          <KeyDates {...planProps} />
          <Features {...planProps} />
          <Links {...planProps} />
        </aside>
      </div>
    </>
  );
};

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
