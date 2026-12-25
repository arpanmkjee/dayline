import { type Context, Hono } from 'hono';
import { listCustomerNames } from '../customers/repository';
import type { AppEnv } from '../env';
import { emptyTrash } from '../files/trash';
import { listOffers, type Offer } from '../home/repository';
import { wordsFor } from '../i18n';
import { type Errors, readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { syncProject } from '../linear/sync';
import { addFeature } from '../plan/repository';
import { forgetSource } from '../plan/source';
import { listTypes, removeType, saveType } from '../types/repository';
import {
  checkTypeName,
  DAYLINE_TYPES,
  DEFAULT_TYPE,
  type ProjectType,
  settingValues,
  valuesOfType,
} from '../types/types';
import { TypeChoice } from '../types/views';
import { DeletePage, WRONG_NAME } from '../ui/delete-page';
import { todayIn } from './days';
import {
  OFFER_FIELD,
  PROJECT_FIELDS,
  type ProjectField,
  type ProjectValues,
  parseProject,
} from './form';
import { withArchivedProject, withProject } from './middleware';
import { showInProjects, showProject } from './page';
import {
  createProject,
  deleteProject,
  listVisibleProjects,
  type Project,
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

interface FormOptions {
  /** The project that is edited. */
  projectId?: string;
  errors?: Errors<ProjectField>;
  /** What filled in the form of a new project. */
  type?: ProjectType;
  offer?: Offer;
  /** A name for a new type that was not saved. */
  typeName?: string;
  typeError?: string;
}

async function showForm(
  c: Context<AppEnv>,
  values: ProjectValues,
  { projectId, errors, type, offer, typeName, typeError }: FormOptions = {},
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
      type={type}
      offer={offer}
      typeName={typeName}
      typeError={typeError}
    />,
    errors || typeError ? 422 : 200,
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

projectAdminRoutes.get('/projects/new', async (c) => {
  const [types, offers] = await Promise.all([listTypes(c.env.DB), listOffers(c.env.DB)]);
  const today = todayIn(c.env.TIME_ZONE);
  const allTypes = [...DAYLINE_TYPES, ...types];
  const offer = offers.find(({ id }) => id === c.req.query('offer'));
  if (offer) {
    // The type of an offer can be gone. Then the offer still gives its days and features.
    const type = allTypes.find(({ id }) => id === offer.typeId) ?? DEFAULT_TYPE;
    const values = { ...valuesOfType(type, today), name: offer.name };
    return showForm(c, { ...values, days: String(offer.dayCount ?? '') }, { offer });
  }
  const chosen = allTypes.find(({ id }) => id === c.req.query('type'));
  if (!chosen) {
    return showInProjects(c, 'New project', <TypeChoice types={types} offers={offers} />);
  }
  return showForm(c, valuesOfType(chosen, today), { type: chosen });
});

projectAdminRoutes.post('/projects', async (c) => {
  const { [OFFER_FIELD]: offerId, ...values } = await readFields(c, [
    ...PROJECT_FIELDS,
    OFFER_FIELD,
  ]);
  const offer = offerId ? (await listOffers(c.env.DB)).find(({ id }) => id === offerId) : undefined;
  const parsed = parseProject(values, await listCustomerNames(c.env.DB));
  if (!parsed.ok) return showForm(c, values, { errors: parsed.errors, offer });
  const id = await createProject(c.env.DB, parsed.value.project, parsed.value.customerId);
  for (const title of offer?.included ?? []) {
    await addFeature(c.env.DB, id, { title, status: 'planned', phaseId: null });
  }
  const isRead = await readLinear(c, id, parsed.value.project.linearProject);
  return c.redirect(`/projects/${id}?notice=project-added${isRead ? '' : '-no-linear'}`, 303);
});

const valuesOfProject = (project: Project): ProjectValues => ({
  name: project.name,
  summary: project.summary,
  start: project.startDate,
  customer: project.customer?.id ?? '',
  repository: project.repository ?? '',
  linear: project.linearProject ?? '',
  ...settingValues(project),
});

projectAdminRoutes.get(`/projects/${ID}/edit`, withProject, (c) =>
  showForm(c, valuesOfProject(c.var.project), { projectId: c.var.project.id }),
);

projectAdminRoutes.post(`/projects/${ID}/type`, withProject, async (c) => {
  const { project } = c.var;
  const { typeName } = await readFields(c, ['typeName']);
  const typeError = checkTypeName(typeName);
  if (typeError) {
    const options = { projectId: project.id, typeName, typeError };
    return showForm(c, valuesOfProject(project), options);
  }
  await saveType(c.env.DB, typeName, project);
  return c.redirect('/projects/new?notice=type-saved', 303);
});

projectAdminRoutes.post(`/project-types/${idParam('typeId')}/remove`, async (c) => {
  const removed = await removeType(c.env.DB, c.req.param('typeId'));
  return removed ? c.redirect('/projects/new?notice=type-removed', 303) : c.notFound();
});

projectAdminRoutes.post(`/projects/${ID}/edit`, withProject, async (c) => {
  const { id, customer } = c.var.project;
  const values = await readFields(c, PROJECT_FIELDS);
  const customers = await listCustomerNames(c.env.DB, customer?.id);
  const parsed = parseProject(values, customers);
  if (!parsed.ok) return showForm(c, values, { projectId: id, errors: parsed.errors });
  if (!(await updateProject(c.env.DB, id, parsed.value.project, parsed.value.customerId))) {
    return showForm(c, values, { projectId: id, errors: { customer: HAS_COMMENTS } });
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
        All updates, comments, testimonials, images and files of this project are deleted, for you
        and for your customer. The records of what your customer approved stay.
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
