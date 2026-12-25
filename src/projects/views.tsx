import type { Approval } from '../approvals/repository';
import { ApprovalRequests, ApprovedList } from '../approvals/views';
import type { CustomerName } from '../customers/repository';
import type { Viewer } from '../env';
import type { Offer } from '../home/repository';
import { useWords } from '../i18n';
import type { Errors } from '../lib/form';
import { MessageScripts } from '../messages/views';
import { Features } from '../plan/features';
import { askedPayments, paymentTitle } from '../plan/payments';
import { groupByPhase, withoutHidden } from '../plan/phases';
import type { Plan } from '../plan/repository';
import { Roadmap } from '../plan/roadmap';
import { describeSource } from '../plan/source';
import { ClosedParts, Demos, Documents, KeyDates, Links, Payment } from '../plan/views';
import type { Problem } from '../problems/repository';
import { Problems } from '../problems/views';
import type { Request } from '../requests/repository';
import { WaitingList } from '../requests/views';
import { SharePicture } from '../share/picture';
import { PublicLink } from '../share/views';
import type { TeamMember } from '../team/repository';
import { ProjectTeam } from '../team/views';
import type { TestimonialView } from '../testimonials/repository';
import { TestimonialSection } from '../testimonials/views';
import { describeType, type ProjectType } from '../types/types';
import { SaveType } from '../types/views';
import { Checkbox, Field } from '../ui/field';
import { Logo, REPOSITORY } from '../ui/layout';
import { joinNames } from '../ui/names';
import type { Update } from '../updates/repository';
import { hasNews, UpdateList } from '../updates/views';
import { Answers } from './answers';
import { dayOfDate, describePosition, formatDate } from './days';
import type { FailedForm } from './failed-form';
import { Finish } from './finish';
import {
  HOURS_PERIODS,
  MAX_DAYS,
  OFFER_FIELD,
  type ProjectField,
  type ProjectValues,
  REMINDERS,
} from './form';
import { LineOfDays, MiniLine } from './line-of-days';
import { viewLine } from './line-view';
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
    {lateDates > 0 && <small class="date-late">{useWords().projects.lateDates(lateDates)}</small>}
    {isAgency && unconfirmedDates > 0 && (
      <small class="date-late">
        {unconfirmedDates === 1
          ? '1 date needs a status'
          : `${unconfirmedDates} dates need a status`}
      </small>
    )}
  </>
);

const ProjectCard = ({ project, details, today, isAgency, showCustomer }: CardProps) => {
  const t = useWords();
  return (
    <article class="card project-card">
      <div class="card-meta">
        {showCustomer && <bdi>{customerName(project)}</bdi>}
        <span>{describePosition(project, today, t)}</span>
      </div>
      <h2 dir="auto">{project.name}</h2>
      <MiniLine project={project} today={today} />
      <p class="latest">
        {t.projects.latest}
        <strong dir="auto">{details?.latestUpdate ?? t.projects.noUpdates}</strong>
      </p>
      {Boolean(details?.waiting) && (
        <p class="waiting-count">
          {isAgency ? 'Waiting for your customer' : t.waiting.title}: {details?.waiting}
        </p>
      )}
      {isAgency && Boolean(details?.openProblems) && (
        <p class="waiting-count">Open problems: {details?.openProblems}</p>
      )}
      <div class="card-foot">
        <span>
          {details?.nextDate ? (
            <>
              {t.projects.next}{' '}
              <strong>
                <bdi>{details.nextDate.title}</bdi>
                {t.comma}
                {formatDate(details.nextDate.date, t, today)}
              </strong>
            </>
          ) : (
            t.projects.noDates
          )}
          <DateWarning {...details} isAgency={isAgency} />
        </span>
        <a href={`/projects/${project.id}`} class="button button-light">
          {t.projects.open}
          <span class="visually-hidden"> {project.name}</span>
        </a>
      </div>
    </article>
  );
};

interface ListProps {
  projects: Project[];
  details: Map<string, CardDetails>;
  today: string;
  viewer: Viewer;
}

export const ProjectList = ({ projects, details, today, viewer }: ListProps) => {
  const t = useWords();
  const isAgency = viewer.role === 'agency';
  const isOwner = viewer.role === 'agency' && viewer.isOwner;
  const open = projects.filter(({ archivedOn }) => !archivedOn);
  const archived = projects.filter(({ archivedOn }) => archivedOn);
  return (
    <>
      <div class="heading-row">
        <h1>{isOwner ? t.projects.all : t.projects.yours}</h1>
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
              : t.projects.none}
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
      {isOwner && (
        <p>
          <a href="/approvals">Approval records</a>
        </p>
      )}
      {archived.length > 0 && (
        <details>
          <summary>
            {t.projects.archived} ({archived.length})
          </summary>
          <ul class="card rows">
            {archived.map((project) => (
              <li class="row">
                <a href={`/projects/${project.id}`} dir="auto">
                  {project.name}
                </a>
                <bdi class="row-end">{customerName(project)}</bdi>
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
  approvals: Approval[];
  /** The names of the people who work on it. Customers see them too. */
  people: string[];
  /** For the owner: everyone in the team, and those who are on this project. */
  team?: TeamMember[];
  members?: TeamMember[];
  updates: Update[];
  /** Never for a visitor. Nothing for a project without the switch. */
  problems?: Problem[];
  /** The question to the customer at the end, or their answer. */
  testimonial?: TestimonialView | null;
  viewer: Viewer;
  today: string;
  pickedDay: number | null;
  failed?: FailedForm;
  /** The public sample: nobody can write, and there are no other projects. */
  isSample?: boolean;
  /** For a visitor with the public link, who can read but not write. */
  shared?: { path: string; hasPayment: boolean; asksPayment: boolean };
  /** The address of the app, for the agency. */
  origin?: string;
}

const Position = ({ project, today }: Pick<DetailProps, 'project' | 'today'>) => {
  const t = useWords();
  const day = dayOfDate(project.startDate, today);
  const { dayCount, finishedOn } = project;
  return dayCount !== null && !finishedOn && day >= 1 && day <= dayCount ? (
    <p class="position">
      {t.days.day(day)}
      <small> {t.days.ofDays(dayCount)}</small>
    </p>
  ) : (
    <p class="position position-long">{describePosition(project, today, t)}</p>
  );
};

export const ProjectDetail = (props: DetailProps) => {
  const { project, requests, approvals, people, updates, viewer, today, pickedDay, failed } = props;
  const { agencyName, isSample, shared, origin = '' } = props;
  const t = useWords();
  const isAgency = viewer.role === 'agency';
  // The status is the same for both sides, so a hidden phase never counts.
  const visible = withoutHidden(props.plan);
  const plan = isAgency ? props.plan : visible;
  const isOwner = viewer.role === 'agency' && viewer.isOwner;
  const canChange = isAgency && !project.archivedOn;
  const planProps = {
    projectPath: `/projects/${project.id}`,
    plan,
    today,
    isAgency: canChange,
    failed,
  };
  /** False before the first day, and after the project is finished. */
  const isRunning = !project.finishedOn && !project.archivedOn && today >= project.startDate;
  const groups = groupByPhase(plan, isRunning);
  const hasRoadmap = !canChange && plan.phases.length > 0;
  const progress = progressOf(project, today);
  const dates = plan.milestones.map(({ date }) => date);
  const view = viewLine(project, today, { picked: pickedDay, dates });
  const payPath = shared?.asksPayment ? `/projects/${project.id}` : undefined;
  // The payments are for the owner and the customer, and not for the team.
  const payments = isOwner || !isAgency ? askedPayments(plan.payments) : [];
  const waiting = [
    ...approvals.filter(({ approved }) => !approved).map(({ title }) => title),
    ...payments.map(({ label }) => paymentTitle(label, t)),
    ...(payPath ? [t.plan.payment] : []),
    ...requests.filter(({ receivedOn }) => !receivedOn).map(({ title }) => title),
  ];
  const newest = updates.find(({ publishedOn }) => publishedOn);
  const answerPath = shared
    ? `/projects/${project.id}${newest ? `/updates/${newest.id}` : ''}`
    : newest && `#ask-${newest.id}`;
  const answers = {
    project,
    plan,
    requests,
    approvals,
    approver: isSample || shared ? undefined : viewer.name,
    updates,
    today,
    answerPath: isSample ? undefined : answerPath,
    payPath,
  };
  // An archived project that never finished has no day to show.
  const hasPicture = isAgency && (project.finishedOn !== null || project.archivedOn === null);
  return (
    <>
      <section class="sky" aria-label={t.projects.where}>
        <Sky progress={progress} />
        <div class="wrap sky-inner">
          <Sun progress={progress} view={view} />
          <div class="sky-words">
            <div class="heading-row">
              <span>
                <strong>{agencyName}</strong>
                {project.customer && ` ${t.projects.forCustomer(project.customer.name)}`}
              </span>
              {isSample && <a href="/dayline">Back to Dayline</a>}
            </div>
            <h1 dir="auto">{project.name}</h1>
            <Position project={project} today={today} />
            <p class="status-line">
              {describeStatus({ project, plan: visible, waiting, today }, t)}
            </p>
          </div>
        </div>
      </section>
      <LineOfDays
        project={project}
        view={view}
        today={today}
        milestones={plan.milestones}
        updates={updates}
        progress={progress}
        isPicked={pickedDay !== null}
      />
      <div class="wrap project-parts">
        {project.finishedOn ? (
          <Finish {...answers} isAgency={isAgency} />
        ) : (
          !isAgency && <Answers {...answers} />
        )}
        {props.testimonial && (
          <TestimonialSection
            view={props.testimonial}
            projectId={project.id}
            agencyName={agencyName}
            person={{ personName: viewer.name, company: customerName(project) }}
            failed={failed}
          />
        )}
        {project.archivedOn && <p class="notice">{t.projects.closed}</p>}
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
        {canChange && (
          <WaitingList {...planProps} requests={requests} asksPayment={payments.length > 0} />
        )}
        {isAgency && <ApprovalRequests {...planProps} approvals={approvals} />}
        {hasRoadmap && <Roadmap groups={groups} today={today} />}
        <div class={hasNews(props) ? 'columns' : 'columns columns-short'}>
          <div class="stack">
            <UpdateList
              project={project}
              updates={updates}
              viewer={viewer}
              failed={failed}
              isSample={isSample}
              sharedPath={shared?.path}
              today={today}
            />
            {!canChange && <Demos plan={plan} />}
            <Problems
              project={project}
              problems={props.problems ?? []}
              viewer={viewer}
              failed={failed}
              isShared={shared !== undefined}
              today={today}
            />
          </div>
          <aside class="stack" aria-label={t.projects.agreed}>
            {isAgency && <PublicLink project={project} origin={origin} isOwner={isOwner} />}
            {hasPicture && <SharePicture project={project} agencyName={agencyName} today={today} />}
            {!hasRoadmap && (
              <Features
                {...planProps}
                groups={groups}
                sourceProblem={
                  project.linearProject && isRunning ? describeSource(project.sourceReadAt) : null
                }
              />
            )}
            <KeyDates {...planProps} />
            {(isOwner || !isAgency) && <Payment {...planProps} />}
            {shared && <ClosedParts {...planProps} hasPayment={shared.hasPayment} />}
            {canChange ? <Links {...planProps} /> : !shared && <Documents {...planProps} />}
            {!isAgency && <ApprovedList approvals={approvals} />}
            <section class="card stack-small" aria-labelledby="about">
              <h2 id="about">{t.projects.about}</h2>
              <p dir="auto">{project.summary}</p>
              {people.length > 1 && (
                <p>
                  {t.projects.team} <strong>{joinNames(people, t)}</strong>
                </p>
              )}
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
      <script type="module" src="/open.js" />
      <MessageScripts canWrite={!isSample && !shared && !project.archivedOn} />
      {!isAgency && (
        <footer class="made-with">
          <div class="wrap heading-row">
            <Logo light href={REPOSITORY} />
            <a href={REPOSITORY}>{t.projects.madeWith}</a>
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
  /** What filled in the form of a new project. */
  type?: ProjectType;
  offer?: Offer;
  typeName?: string;
  typeError?: string;
}

export const ProjectForm = (props: FormProps) => {
  const { projectId, customers, values, errors = {}, type, offer } = props;
  const back = projectId ? `/projects/${projectId}` : '/projects';
  return (
    <>
      <div class="stack-small">
        <h1>{projectId ? 'Edit project' : 'New project'}</h1>
        {type && (
          <p>
            <strong dir="auto">{type.name}</strong>: {describeType(type)}{' '}
            <a href="/projects/new">Choose another type</a>
          </p>
        )}
        {offer && (
          <p>
            From your standard offer <strong dir="auto">{offer.name}</strong>. These become the
            features of the project: {offer.included.join(', ')}.
          </p>
        )}
      </div>
      <form
        method="post"
        action={projectId ? `/projects/${projectId}/edit` : '/projects'}
        class="card form-grid"
      >
        {offer && <input type="hidden" name={OFFER_FIELD} value={offer.id} />}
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
          label="Number of days (leave this empty for no end date)"
          name="days"
          type="number"
          value={values.days}
          error={errors.days}
          min={1}
          max={MAX_DAYS}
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
        <Field
          label="GitHub repository, to write drafts from your work (optional)"
          name="repository"
          value={values.repository}
          error={errors.repository}
          maxlength={200}
        />
        <Field
          label="Linear project, to fill the phases (optional)"
          name="linear"
          value={values.linear}
          error={errors.linear}
          hint="Paste the address of the project page in Linear. Your customer sees the names and dates of the milestones, and how many issues are finished. They see nothing else from Linear. If they can report problems, each report becomes an issue there."
          maxlength={400}
        />
        <Checkbox
          label="Put the text of each update in the email"
          name="emailText"
          checked={values.emailText === 'on'}
          hint="Your customer reads it without signing in, and so can anyone who gets the email from them."
        />
        <Checkbox
          label="Show the hours to your customer"
          name="showHours"
          checked={values.showHours === 'on'}
          hint="For work that you bill by the hour. You can add the hours to each update."
        />
        <div class="agreed-hours">
          <Field
            label="Agreed hours (optional)"
            name="agreedHours"
            value={values.agreedHours}
            error={errors.agreedHours}
            inputmode="decimal"
            maxlength={7}
          />
        </div>
        <div class="agreed-hours">
          <Field label="Count the hours for" name="hoursPeriod">
            {Object.entries(HOURS_PERIODS).map(([period, label]) => (
              <option value={period} selected={period === values.hoursPeriod}>
                {label}
              </option>
            ))}
          </Field>
        </div>
        <Checkbox
          label="Let your customer report problems"
          name="showProblems"
          checked={values.showProblems === 'on'}
          hint="They see which problems are open and which are fixed. If you turn this off later, the reports are hidden and not deleted."
        />
        <div class="actions">
          <button type="submit" class="button">
            {projectId ? 'Save project' : 'Add project'}
          </button>
          <a href={back}>Cancel</a>
        </div>
      </form>
      {projectId && (
        <SaveType projectId={projectId} name={props.typeName} error={props.typeError} />
      )}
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
