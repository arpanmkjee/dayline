import type { CustomerName } from '../customers/repository';
import type { Viewer } from '../env';
import type { Errors } from '../lib/form';
import type { Plan } from '../plan/repository';
import { Features, KeyDates, Links, Payment } from '../plan/views';
import type { Request } from '../requests/repository';
import { WaitingList } from '../requests/views';
import { Checkbox, Field } from '../ui/field';
import type { Update } from '../updates/repository';
import { UpdateList } from '../updates/views';
import { describePosition, formatDate } from './days';
import type { FailedForm } from './failed-form';
import { MAX_DAYS, type ProjectField, type ProjectValues, REMINDERS } from './form';
import { LineOfDays, MiniLine } from './line-of-days';
import type { CardDetails, Project } from './repository';

const customerName = ({ customer }: Project) => customer?.name ?? 'No customer yet';

interface CardProps {
  project: Project;
  details?: CardDetails;
  today: string;
  isAgency: boolean;
  showCustomer: boolean;
}

interface DateWarningProps {
  lateDates?: number;
  unconfirmedDates?: number;
  isAgency: boolean;
}

/** The customer sees what is late. Only the agency can answer what is not confirmed. */
const DateWarning = ({ lateDates = 0, unconfirmedDates = 0, isAgency }: DateWarningProps) => (
  <>
    {lateDates > 0 && (
      <small class="date-late">
        {lateDates === 1 ? '1 date is late' : `${lateDates} dates are late`}
      </small>
    )}
    {isAgency && unconfirmedDates > 0 && (
      <small class="date-late">
        {unconfirmedDates === 1
          ? '1 date needs a status'
          : `${unconfirmedDates} dates need a status`}
      </small>
    )}
  </>
);

const ProjectCard = ({ project, details, today, isAgency, showCustomer }: CardProps) => (
  <article class="card project-card">
    <div class="card-meta">
      {showCustomer && <span>{customerName(project)}</span>}
      <span>{describePosition(project, today)}</span>
    </div>
    <h2>{project.name}</h2>
    <MiniLine {...project} today={today} />
    <p class="latest">
      Latest update
      <strong>{details?.latestUpdate ?? 'No updates yet'}</strong>
    </p>
    {Boolean(details?.waiting) && (
      <p class="waiting-count">
        {isAgency ? 'Waiting for your customer' : 'Waiting for you'}: {details?.waiting}
      </p>
    )}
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
        <DateWarning {...details} isAgency={isAgency} />
      </span>
      <a href={`/projects/${project.id}`} class="button button-light">
        Open project<span class="visually-hidden"> {project.name}</span>
      </a>
    </div>
  </article>
);

interface ListProps {
  projects: Project[];
  details: Map<string, CardDetails>;
  today: string;
  viewer: Viewer;
}

export const ProjectList = ({ projects, details, today, viewer }: ListProps) => {
  const isAgency = viewer.role === 'agency';
  return (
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
            : 'There are no projects here yet. You see a project as soon as your agency opens it.'}
        </p>
      )}
      <div class="project-grid">
        {projects.map((project) => (
          <ProjectCard
            project={project}
            details={details.get(project.id)}
            today={today}
            isAgency={isAgency}
            showCustomer={isAgency || viewer.companies.length > 1}
          />
        ))}
      </div>
    </>
  );
};

interface DetailProps {
  project: Project;
  plan: Plan;
  requests: Request[];
  updates: Update[];
  viewer: Viewer;
  today: string;
  pickedDay: number | null;
  failed?: FailedForm;
  /** The public sample: nobody can write, and there are no other projects. */
  isSample?: boolean;
}

export const ProjectDetail = (props: DetailProps) => {
  const { project, plan, requests, updates, viewer, today, pickedDay, failed, isSample } = props;
  const isAgency = viewer.role === 'agency';
  const planProps = { projectPath: `/projects/${project.id}`, plan, today, isAgency, failed };
  return (
    <>
      <div class="project-head">
        {isSample ? <a href="/">Back to Dayline</a> : <a href="/projects">All projects</a>}
        <div class="heading-row">
          <h1>{project.name}</h1>
          <strong class="position">{describePosition(project, today)}</strong>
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
            Customer: <strong>{customerName(project)}</strong>
          </p>
          <div class="actions">
            <form method="post" action={`/projects/${project.id}/finished`}>
              <button
                type="submit"
                name="status"
                value={project.finishedOn ? 'open' : 'finished'}
                class="button button-light"
              >
                {project.finishedOn ? 'Open again' : 'Mark as finished'}
              </button>
            </form>
            <a href={`/projects/${project.id}/edit`} class="button button-light">
              Edit project
            </a>
          </div>
        </div>
      )}
      <WaitingList {...planProps} requests={requests} />
      <div class="columns">
        <UpdateList
          project={project}
          updates={updates}
          viewer={viewer}
          failed={failed}
          isSample={isSample}
        />
        <aside class="stack" aria-label="What we agreed">
          <KeyDates {...planProps} />
          <Features {...planProps} />
          <Links {...planProps} />
          <Payment {...planProps} />
        </aside>
      </div>
    </>
  );
};

interface FormProps {
  /** The project that is edited, or nothing for a new project. */
  projectId?: string;
  customers: CustomerName[];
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
        <Field label="Customer" name="customer" error={errors.customer}>
          <option value="">No customer yet</option>
          {customers.map(({ id, name }) => (
            <option value={id} selected={id === values.customer}>
              {name}
            </option>
          ))}
        </Field>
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
        <Field label="Remind me to write an update" name="remind" error={errors.remind}>
          {Object.entries(REMINDERS).map(([days, label]) => (
            <option value={days} selected={days === values.remind}>
              {label}
            </option>
          ))}
        </Field>
        <Checkbox
          label="Put the text of each update in the email"
          name="emailText"
          checked={values.emailText === 'on'}
          hint="Your customer reads it without signing in, and so can anyone who gets the email from them."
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
