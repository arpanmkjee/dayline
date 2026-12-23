import { type Context, Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { listCustomerNames } from '../customers/repository';
import type { AppEnv } from '../env';
import { readFields } from '../lib/form';
import { ID } from '../lib/id';
import { Page } from '../ui/layout';
import { readNotice } from '../ui/notices';
import { type Markup, render } from '../ui/render';
import { todayIn } from './days';
import { PROJECT_FIELDS, parseProject } from './form';
import {
  createProject,
  findVisibleProject,
  listVisibleProjects,
  updateProject,
} from './repository';
import { ProjectDetail, ProjectForm, ProjectList } from './views';

const show = (
  c: Context<AppEnv>,
  title: string,
  content: Markup,
  status: ContentfulStatusCode = 200,
) =>
  render(
    c,
    <Page
      title={title}
      viewer={c.var.viewer}
      agencyName={c.env.AGENCY_NAME}
      current="projects"
      notice={readNotice(c.req.query('notice'))}
    >
      {content}
    </Page>,
    status,
  );

/** Pages for everyone who is signed in. */
export const projectRoutes = new Hono<AppEnv>();

projectRoutes.get('/projects', async (c) => {
  const projects = await listVisibleProjects(c.env.DB, c.var.viewer);
  const isAgency = c.var.viewer.role === 'agency';
  return show(
    c,
    'Projects',
    <ProjectList projects={projects} today={todayIn(c.env.TIME_ZONE)} isAgency={isAgency} />,
  );
});

projectRoutes.get(`/projects/${ID}`, async (c) => {
  const project = await findVisibleProject(c.env.DB, c.var.viewer, c.req.param('id'));
  if (!project) return c.notFound();
  const isAgency = c.var.viewer.role === 'agency';
  return show(
    c,
    project.name,
    <ProjectDetail project={project} today={todayIn(c.env.TIME_ZONE)} isAgency={isAgency} />,
  );
});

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
  return show(c, 'New project', <ProjectForm customers={customers} values={values} />);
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
    return show(
      c,
      'New project',
      <ProjectForm customers={customers} values={values} errors={errors} />,
      422,
    );
  }
  const id = await createProject(c.env.DB, parsed.value, values.customer || null);
  return c.redirect(`/projects/${id}?notice=project-added`, 303);
});

projectAdminRoutes.get(`/projects/${ID}/edit`, async (c) => {
  const project = await findVisibleProject(c.env.DB, c.var.viewer, c.req.param('id'));
  if (!project) return c.notFound();
  const values = {
    name: project.name,
    summary: project.summary,
    start: project.startDate,
    days: String(project.dayCount),
    customer: '',
  };
  return show(c, 'Edit project', <ProjectForm projectId={project.id} values={values} />);
});

projectAdminRoutes.post(`/projects/${ID}/edit`, async (c) => {
  const id = c.req.param('id');
  const values = { ...(await readFields(c, PROJECT_FIELDS)), customer: '' };
  const parsed = parseProject(values);
  if (!parsed.ok) {
    return show(
      c,
      'Edit project',
      <ProjectForm projectId={id} values={values} errors={parsed.errors} />,
      422,
    );
  }
  if (!(await updateProject(c.env.DB, id, parsed.value))) return c.notFound();
  return c.redirect(`/projects/${id}?notice=project-saved`, 303);
});
