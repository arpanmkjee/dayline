import { type Context, Hono } from 'hono';
import { listCustomerNames } from '../customers/repository';
import type { AppEnv } from '../env';
import { type Errors, readFields } from '../lib/form';
import { ID } from '../lib/id';
import { todayIn } from './days';
import { PROJECT_FIELDS, type ProjectField, type ProjectValues, parseProject } from './form';
import { withProject } from './middleware';
import { showInProjects, showProject } from './page';
import {
  createProject,
  listVisibleProjects,
  readCardDetails,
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
  const projects = await listVisibleProjects(c.env.DB, c.var.viewer);
  const details = await readCardDetails(c.env.DB, projects, today);
  return showInProjects(
    c,
    'Projects',
    <ProjectList projects={projects} details={details} today={today} viewer={c.var.viewer} />,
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
  return showInProjects(
    c,
    projectId ? 'Edit project' : 'New project',
    <ProjectForm
      projectId={projectId}
      customers={await listCustomerNames(c.env.DB)}
      values={values}
      errors={errors}
    />,
    errors ? 422 : 200,
  );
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
  }),
);

projectAdminRoutes.post('/projects', async (c) => {
  const values = await readFields(c, PROJECT_FIELDS);
  const parsed = parseProject(values, await listCustomerNames(c.env.DB));
  if (!parsed.ok) return showForm(c, values, undefined, parsed.errors);
  const id = await createProject(c.env.DB, parsed.value.project, parsed.value.customerId);
  return c.redirect(`/projects/${id}?notice=project-added`, 303);
});

projectAdminRoutes.get(`/projects/${ID}/edit`, withProject, (c) => {
  const { project } = c.var;
  const values = {
    name: project.name,
    summary: project.summary,
    start: project.startDate,
    days: String(project.dayCount),
    customer: project.customer?.id ?? '',
    emailText: project.emailText ? 'on' : '',
    remind: String(project.remindAfter),
  };
  return showForm(c, values, project.id);
});

projectAdminRoutes.post(`/projects/${ID}/edit`, withProject, async (c) => {
  const { id } = c.var.project;
  const values = await readFields(c, PROJECT_FIELDS);
  const parsed = parseProject(values, await listCustomerNames(c.env.DB));
  if (!parsed.ok) return showForm(c, values, id, parsed.errors);
  if (!(await updateProject(c.env.DB, id, parsed.value.project, parsed.value.customerId))) {
    return showForm(c, values, id, { customer: HAS_COMMENTS });
  }
  return c.redirect(`/projects/${id}?notice=project-saved`, 303);
});

projectAdminRoutes.post(`/projects/${ID}/finished`, withProject, async (c) => {
  const { id } = c.var.project;
  const finished = (await readFields(c, ['status'])).status === 'finished';
  await setFinished(c.env.DB, id, finished ? todayIn(c.env.TIME_ZONE) : null);
  return c.redirect(`/projects/${id}?notice=project-${finished ? 'finished' : 'reopened'}`, 303);
});
