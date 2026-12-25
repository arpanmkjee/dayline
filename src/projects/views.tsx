import type { CustomerName } from '../customers/repository';
import type { Viewer } from '../env';
import type { Errors } from '../lib/form';
import type { Plan } from '../plan/repository';
import { ClosedParts, Features, KeyDates, Links, Payment } from '../plan/views';
import type { Request } from '../requests/repository';
import { WaitingList } from '../requests/views';
import { PublicLink } from '../share/views';
import type { TeamMember } from '../team/repository';
import { ProjectTeam } from '../team/views';
import { Checkbox, Field } from '../ui/field';
import { Logo, REPOSITORY } from '../ui/layout';
import { joinNames } from '../ui/names';
import type { Update } from '../updates/repository';
import { UpdateList } from '../updates/views';
import { Answers } from './answers';
import { dayOfDate, describePosition, formatDate } from './days';
import type { FailedForm } from './failed-form';
import { MAX_DAYS, type ProjectField, type ProjectValues, REMINDERS } from './form';
import { LineOfDays, MiniLine } from './line-of-days';
import type { CardDetails, Project } from './repository';
import { progressOf, Sky, Sun } from './sky';
import { describeStatus } from './status';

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
  const isOwner = viewer.role === 'agency' && viewer.isOwner;
  const open = projects.filter(({ archivedOn }) => !archivedOn);
  const archived = projects.filter(({ archivedOn }) => archivedOn);
  return (
    <>
      <div class="heading-row">
        <h1>{isOwner ? 'All projects' : 'Your projects'}</h1>
        {isOwner && (
          <a href="/projects/new" class="button">
            New project
          </a>
        )}
      </div>
      {open.length === 0 && (
        <p class="card">
          {isOwner
            ? 'There are no projects yet. Add the first one.'
            : isAgency
              ? 'No project is assigned to you yet.'
              : 'There are no projects here yet. You see a project as soon as your agency opens it.'}
        </p>
      )}
      <div class="project-grid">
        {open.map((project) => (
          <ProjectCard
            project={project}
            details={details.get(project.id)}
            today={today}
            isAgency={isAgency}
            showCustomer={isAgency || viewer.companies.length > 1}
          />
        ))}
      </div>
      {archived.length > 0 && (
        <details>
          <summary>Archived projects ({archived.length})</summary>
          <ul class="card rows">
            {archived.map((project) => (
              <li class="row">
                <a href={`/projects/${project.id}`}>{project.name}</a>
                <span class="row-end">{customerName(project)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
};

/** For the agency, in place of the buttons that an open project has. */
const ArchivedTools = ({ project }: { project: Project }) => (
  <div class="heading-row">
    <p>
      Customer: <strong>{customerName(project)}</strong>
    </p>
    <div class="actions">
      <form method="post" action={`/projects/${project.id}/archived`}>
        <button type="submit" name="status" value="open" class="button button-light">
          Restore project
        </button>
      </form>
      <a href={`/projects/${project.id}/delete`}>Delete project</a>
    </div>
  </div>
);

interface DetailProps {
  agencyName: string;
  project: Project;
  plan: Plan;
  requests: Request[];
  /** The names of the people who work on it. Customers see them too. */
  people: string[];
  /** For the owner: everyone in the team, and those who are on this project. */
  team?: TeamMember[];
  members?: TeamMember[];
  updates: Update[];
  viewer: Viewer;
  today: string;
  pickedDay: number | null;
  failed?: FailedForm;
  /** The public sample: nobody can write, and there are no other projects. */
  isSample?: boolean;
  /** For a visitor with the public link, who can read but not write. */
  shared?: { path: string; hasPayment: boolean };
  /** The address of the app, for the agency. */
  origin?: string;
}

const Position = ({ project, today }: Pick<DetailProps, 'project' | 'today'>) => {
  const day = dayOfDate(project.startDate, today);
  const isRunning = !project.finishedOn && day >= 1 && day <= project.dayCount;
  return isRunning ? (
    <p class="position">
      Day {day}
      <small> of {project.dayCount}</small>
    </p>
  ) : (
    <p class="position position-long">{describePosition(project, today)}</p>
  );
};

export const ProjectDetail = (props: DetailProps) => {
  const { project, plan, requests, people, updates, viewer, today, pickedDay, failed } = props;
  const { agencyName, isSample, shared, origin = '' } = props;
  const isAgency = viewer.role === 'agency';
  const isOwner = viewer.role === 'agency' && viewer.isOwner;
  const canChange = isAgency && !project.archivedOn;
  const planProps = {
    projectPath: `/projects/${project.id}`,
    plan,
    today,
    isAgency: canChange,
    failed,
  };
  const progress = progressOf(project, today);
  const newest = updates.find(({ publishedOn }) => publishedOn);
  const answerPath = shared
    ? `/projects/${project.id}${newest ? `/updates/${newest.id}` : ''}`
    : newest && `#ask-${newest.id}`;
  return (
    <>
      <section class="sky" aria-label="Where the project stands">
        <Sky progress={progress} />
        <div class="wrap sky-inner">
          <Sun progress={progress} dayCount={project.dayCount} />
          <div class="sky-words">
            <div class="heading-row">
              <span>
                <strong>{agencyName}</strong>
                {project.customer && ` for ${project.customer.name}`}
              </span>
              {isSample && <a href="/">Back to Dayline</a>}
              {!isSample && !shared && <a href="/projects">All projects</a>}
            </div>
            <h1>{project.name}</h1>
            <Position project={project} today={today} />
            <p class="status-line">
              {describeStatus({ project, milestones: plan.milestones, requests, today })}
            </p>
          </div>
        </div>
      </section>
      <LineOfDays
        {...project}
        today={today}
        milestones={plan.milestones}
        updates={updates}
        picked={pickedDay}
        progress={progress}
      />
      <div class="wrap project-parts">
        {!isAgency && (
          <Answers
            project={project}
            milestones={plan.milestones}
            requests={requests}
            updates={updates}
            today={today}
            answerPath={isSample ? undefined : answerPath}
          />
        )}
        {project.archivedOn && (
          <p class="notice">This project is archived. You can read it, but nobody can change it.</p>
        )}
        {isOwner && project.archivedOn && <ArchivedTools project={project} />}
        {canChange && (
          <div class="heading-row">
            <p>
              Customer: <strong>{customerName(project)}</strong>
            </p>
            {isOwner && (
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
            )}
          </div>
        )}
        {canChange && <WaitingList {...planProps} requests={requests} />}
        <div class="columns">
          <UpdateList
            project={project}
            updates={updates}
            viewer={viewer}
            failed={failed}
            isSample={isSample}
            sharedPath={shared?.path}
          />
          <aside class="stack" aria-label="What we agreed">
            {isAgency && <PublicLink project={project} origin={origin} isOwner={isOwner} />}
            <Features {...planProps} />
            <KeyDates {...planProps} />
            <Links {...planProps} isShared={shared !== undefined} />
            {(isOwner || !isAgency) && <Payment {...planProps} />}
            {shared && <ClosedParts {...planProps} hasPayment={shared.hasPayment} />}
            <section class="card stack-small" aria-labelledby="about">
              <h2 id="about">About this project</h2>
              <p>{project.summary}</p>
              <p>
                Working on this project: <strong>{joinNames(people)}</strong>
              </p>
            </section>
            {isOwner && canChange && (
              <ProjectTeam
                projectPath={planProps.projectPath}
                team={props.team ?? []}
                members={props.members ?? []}
              />
            )}
          </aside>
        </div>
      </div>
      {!isAgency && (
        <footer class="made-with">
          <div class="wrap heading-row">
            <Logo light href={REPOSITORY} />
            <a href={REPOSITORY}>Make a page like this for your clients</a>
          </div>
        </footer>
      )}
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
      {projectId && (
        <details>
          <summary>Archive or delete this project</summary>
          <form method="post" action={`${back}/archived`} class="stack-small">
            <p>
              In the archive, you and your customer can still read the project, but nobody can
              change it. You can restore it at any time.
            </p>
            <div class="actions">
              <button type="submit" name="status" value="archived" class="button button-light">
                Archive project
              </button>
              <a href={`${back}/delete`}>Delete project</a>
            </div>
          </form>
        </details>
      )}
    </>
  );
};
