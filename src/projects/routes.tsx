import { type Context, Hono } from 'hono';
import { listCustomerNames } from '../customers/repository';
import type { AppEnv } from '../env';
import { emptyTrash } from '../files/trash';
import { wordsFor } from '../i18n';
import { type Errors, readFields } from '../lib/form';
import { ID } from '../lib/id';
import { syncProject } from '../linear/sync';
import { forgetSource } from '../plan/source';
import { DeletePage, WRONG_NAME } from '../ui/delete-page';
import { todayIn } from './days';
import { PROJECT_FIELDS, type ProjectField, type ProjectValues, parseProject } from './form';
import { withArchivedProject, withProject } from './middleware';
import { showInProjects, showProject } from './page';
import {
  createProject,
  deleteProject,
  listVisibleProjects,
  readCardDetails,
  setArchived,
  setFinished,
  updateProject,
} from './repository';
import { ProjectForm, ProjectList } from './views';

const HAS_COMMENTS =
  'Another customer wrote comments on this project. Add a new project for this customer.';

/** Pages for everyone who is signed in. */
export const projectRoutes = new Hono<AppEnv>();

projectRoutes.get('/projects', async (c) => {
  const today = todayIn(c.env.TIME_ZONE);
  const { viewer } = c.var;
  const projects = await listVisibleProjects(c.env.DB, viewer);
  const details = await readCardDetails(
    c.env.DB,
    projects.filter(({ archivedOn }) => !archivedOn),
    today,
    viewer.role === 'customer' || viewer.isOwner,
  );
  return showInProjects(
    c,
    wordsFor(viewer.language).frame.projects,
    <ProjectList projects={projects} details={details} today={today} viewer={viewer} />,
  );
});

projectRoutes.get(`/projects/${ID}`, withProject, (c) => showProject(c));

/** Changes, for the agency only. */
export const projectAdminRoutes = new Hono<AppEnv>();

async function showForm(
  c: Context<AppEnv>,
  values: ProjectValues,
  projectId?: string,
  errors?: Errors<ProjectField>,
) {
  const current = projectId ? (c.var.project.customer?.id ?? null) : null;
  return showInProjects(
    c,
    projectId ? 'Edit project' : 'New project',
    <ProjectForm
      projectId={projectId}
      customers={await listCustomerNames(c.env.DB, current)}
      values={values}
      errors={errors}
    />,
    errors ? 422 : 200,
  );
}

/** Shows the phases at once, without a wait for the next hour. False when Linear gives nothing. */
async function readLinear(c: Context<AppEnv>, id: string, linearProject: string | null) {
  if (!linearProject) return true;
  try {
    await syncProject(c.env, { id, linearProject });
    return true;
  } catch (cause) {
    console.error('Linear did not give the phases.', cause);
    return false;
  }
}

projectAdminRoutes.get('/projects/new', (c) =>
  showForm(c, {
    name: '',
    summary: '',
    start: todayIn(c.env.TIME_ZONE),
    days: '21',
    customer: '',
    emailText: '',
    remind: '3',
    repository: '',
    linear: '',
    showHours: '',
    agreedHours: '',
    hoursPeriod: 'project',
    showProblems: '',
  }),
);

projectAdminRoutes.post('/projects', async (c) => {
  const values = await readFields(c, PROJECT_FIELDS);
  const parsed = parseProject(values, await listCustomerNames(c.env.DB));
  if (!parsed.ok) return showForm(c, values, undefined, parsed.errors);
  const id = await createProject(c.env.DB, parsed.value.project, parsed.value.customerId);
  const isRead = await readLinear(c, id, parsed.value.project.linearProject);
  return c.redirect(`/projects/${id}?notice=project-added${isRead ? '' : '-no-linear'}`, 303);
});

projectAdminRoutes.get(`/projects/${ID}/edit`, withProject, (c) => {
  const { project } = c.var;
  const values = {
    name: project.name,
    summary: project.summary,
    start: project.startDate,
    days: String(project.dayCount ?? ''),
    customer: project.customer?.id ?? '',
    emailText: project.emailText ? 'on' : '',
    remind: String(project.remindAfter),
    repository: project.repository ?? '',
    linear: project.linearProject ?? '',
    showHours: project.showHours ? 'on' : '',
    agreedHours: String(project.agreedHours ?? ''),
    hoursPeriod: project.hoursMonthly ? 'month' : 'project',
    showProblems: project.showProblems ? 'on' : '',
  };
  return showForm(c, values, project.id);
});

projectAdminRoutes.post(`/projects/${ID}/edit`, withProject, async (c) => {
  const { id, customer } = c.var.project;
  const values = await readFields(c, PROJECT_FIELDS);
  const customers = await listCustomerNames(c.env.DB, customer?.id);
  const parsed = parseProject(values, customers);
  if (!parsed.ok) return showForm(c, values, id, parsed.errors);
  if (!(await updateProject(c.env.DB, id, parsed.value.project, parsed.value.customerId))) {
    return showForm(c, values, id, { customer: HAS_COMMENTS });
  }
  const { linearProject } = parsed.value.project;
  if (linearProject !== c.var.project.linearProject) await forgetSource(c.env.DB, id);
  const isRead = await readLinear(c, id, linearProject);
  return c.redirect(`/projects/${id}?notice=project-saved${isRead ? '' : '-no-linear'}`, 303);
});

projectAdminRoutes.post(`/projects/${ID}/finished`, withProject, async (c) => {
  const { id } = c.var.project;
  const finished = (await readFields(c, ['status'])).status === 'finished';
  await setFinished(c.env.DB, id, finished ? todayIn(c.env.TIME_ZONE) : null);
  return c.redirect(`/projects/${id}?notice=project-${finished ? 'finished' : 'reopened'}`, 303);
});

projectAdminRoutes.post(`/projects/${ID}/archived`, withArchivedProject, async (c) => {
  const { id } = c.var.project;
  const archive = (await readFields(c, ['status'])).status === 'archived';
  await setArchived(c.env.DB, id, archive ? todayIn(c.env.TIME_ZONE) : null);
  return c.redirect(`/projects/${id}?notice=project-${archive ? 'archived' : 'restored'}`, 303);
});

const showDelete = (c: Context<AppEnv>, error?: string) => {
  const { id, name } = c.var.project;
  const page = (
    <DeletePage
      kind="project"
      name={name}
      action={`/projects/${id}/delete`}
      back={`/projects/${id}`}
      error={error}
    >
      <p>
        All updates, comments, images and files of this project are deleted, for you and for your
        customer. The records of what your customer approved stay.
      </p>
    </DeletePage>
  );
  return showInProjects(c, 'Delete project', page, error ? 422 : 200);
};

projectAdminRoutes.get(`/projects/${ID}/delete`, withArchivedProject, (c) => showDelete(c));

projectAdminRoutes.post(`/projects/${ID}/delete`, withArchivedProject, async (c) => {
  const { project } = c.var;
  const { confirm } = await readFields(c, ['confirm']);
  if (confirm !== project.name) return showDelete(c, WRONG_NAME);
  await deleteProject(c.env.DB, project.id);
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return c.redirect('/projects?notice=project-deleted', 303);
});
