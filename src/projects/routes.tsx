import { Hono } from 'hono';
import { listCustomerNames } from '../customers/repository';
import type { AppEnv } from '../env';
import { readFields } from '../lib/form';
import { ID } from '../lib/id';
import { todayIn } from './days';
import { PROJECT_FIELDS, parseProject } from './form';
import { withProject } from './middleware';
import { showInProjects, showProject } from './page';
import { createProject, listVisibleProjects, readCardDetails, updateProject } from './repository';
import { ProjectForm, ProjectList } from './views';

/** Pages for everyone who is signed in. */
export const projectRoutes = new Hono<AppEnv>();

projectRoutes.get('/projects', async (c) => {
  const today = todayIn(c.env.TIME_ZONE);
  const projects = await listVisibleProjects(c.env.DB, c.var.viewer);
  const details = await readCardDetails(c.env.DB, projects, today);
  const isAgency = c.var.viewer.role === 'agency';
  return showInProjects(
    c,
    'Projects',
    <ProjectList projects={projects} details={details} today={today} isAgency={isAgency} />,
  );
});

projectRoutes.get(`/projects/${ID}`, withProject, (c) => showProject(c));

/** Changes, for the agency only. */
export const projectAdminRoutes = new Hono<AppEnv>();

projectAdminRoutes.get('/projects/new', async (c) => {
  const values = {
    name: '',
    summary: '',
    start: todayIn(c.env.TIME_ZONE),
    days: '21',
    customer: '',
  };
  const customers = await listCustomerNames(c.env.DB);
  return showInProjects(c, 'New project', <ProjectForm customers={customers} values={values} />);
});

projectAdminRoutes.post('/projects', async (c) => {
  const values = await readFields(c, [...PROJECT_FIELDS, 'customer']);
  const customers = await listCustomerNames(c.env.DB);
  const parsed = parseProject(values);
  const errors = parsed.ok ? {} : parsed.errors;
  if (values.customer && !customers.some(({ id }) => id === values.customer)) {
    errors.customer = 'Choose a customer from the list.';
  }
  if (!parsed.ok || errors.customer) {
    return showInProjects(
      c,
      'New project',
      <ProjectForm customers={customers} values={values} errors={errors} />,
      422,
    );
  }
  const id = await createProject(c.env.DB, parsed.value, values.customer || null);
  return c.redirect(`/projects/${id}?notice=project-added`, 303);
});

projectAdminRoutes.get(`/projects/${ID}/edit`, withProject, (c) => {
  const { project } = c.var;
  const values = {
    name: project.name,
    summary: project.summary,
    start: project.startDate,
    days: String(project.dayCount),
    customer: '',
  };
  return showInProjects(c, 'Edit project', <ProjectForm projectId={project.id} values={values} />);
});

projectAdminRoutes.post(`/projects/${ID}/edit`, async (c) => {
  const id = c.req.param('id');
  const values = { ...(await readFields(c, PROJECT_FIELDS)), customer: '' };
  const parsed = parseProject(values);
  if (!parsed.ok) {
    return showInProjects(
      c,
      'Edit project',
      <ProjectForm projectId={id} values={values} errors={parsed.errors} />,
      422,
    );
  }
  if (!(await updateProject(c.env.DB, id, parsed.value))) return c.notFound();
  return c.redirect(`/projects/${id}?notice=project-saved`, 303);
});
