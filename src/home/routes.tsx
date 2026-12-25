import { type Context, Hono } from 'hono';
import { readCookie } from '../auth/cookies';
import { findViewer } from '../auth/sessions';
import type { AppEnv } from '../env';
import { emptyTrash } from '../files/trash';
import { isLanguage, languageOf } from '../i18n';
import { imageTypeOf, MAX_IMAGE_SIZE } from '../images/rules';
import { readFields, readForm } from '../lib/form';
import { idParam } from '../lib/id';
import { listTestimonials, setOnHome } from '../testimonials/repository';
import { listTypes } from '../types/repository';
import { DAYLINE_TYPES } from '../types/types';
import { render } from '../ui/render';
import {
  ABOUT_FIELDS,
  CONTACT_FIELDS,
  checkServices,
  checkSteps,
  OFFER_FIELDS,
  PROJECT_FIELDS,
  parseAbout,
  parseContact,
  parseHomeProject,
  parseOffer,
  readServices,
  readSteps,
} from './form';
import { partPath, showHome } from './page';
import { PublicHome } from './public-page';
import {
  addHomeProject,
  addOffer,
  canTurnOn,
  findPicture,
  isHomeOn,
  listHomeProjects,
  listOffers,
  readHome,
  removeHomeProject,
  removeOffer,
  removePhoto,
  saveAbout,
  saveContact,
  saveExperience,
  saveHomeProject,
  saveOffer,
  savePicture,
  saveServices,
  setHomeOn,
} from './repository';

async function showPublic(c: Context<AppEnv>, isPreview: boolean) {
  const [home, projects, testimonials, offers] = await Promise.all([
    readHome(c.env.DB),
    listHomeProjects(c.env.DB),
    listTestimonials(c.env.DB),
    listOffers(c.env.DB),
  ]);
  const chosen = c.req.query('language');
  return render(
    c,
    <PublicHome
      home={home}
      projects={projects}
      testimonials={testimonials}
      offers={offers}
      agencyName={c.env.AGENCY_NAME}
      ownerName={c.env.OWNER_NAME}
      timeZone={c.env.TIME_ZONE}
      language={isLanguage(chosen) ? chosen : languageOf(c)}
      isPreview={isPreview}
    />,
  );
}

async function findSignedIn(c: Context<AppEnv>) {
  const session = readCookie(c, 'dayline_session');
  return session ? findViewer(c.env, session) : null;
}

/** The home page of the owner, for everyone. While it is off, the next routes answer. */
export const homeRoutes = new Hono<AppEnv>();

homeRoutes.get('/', async (c, next) => {
  if (!(await isHomeOn(c.env.DB))) return next();
  if (await findSignedIn(c)) return c.redirect('/projects', 303);
  return showPublic(c, false);
});

homeRoutes.get(`/home/pictures/${idParam('pictureId')}`, async (c) => {
  const id = c.req.param('pictureId');
  const picture = await findPicture(c.env.DB, id);
  if (!picture) return c.notFound();
  if (!picture.isPublic) {
    const viewer = await findSignedIn(c);
    if (viewer?.role !== 'agency' || !viewer.isOwner) return c.notFound();
  }
  const contents = await c.env.FILES.get(id, 'stream');
  return contents ? c.body(contents, 200, { 'Content-Type': picture.type }) : c.notFound();
});

/** The settings of the page, for the owner. */
export const homeAdminRoutes = new Hono<AppEnv>();

homeAdminRoutes.get('/home', (c) => showHome(c));
homeAdminRoutes.get('/home/preview', (c) => showPublic(c, true));

homeAdminRoutes.post('/home', async (c) => {
  const isOn = (await readFields(c, ['status'])).status === 'on';
  // The page has no button for this until the page has a title and a contact.
  if (isOn && !canTurnOn(await readHome(c.env.DB))) return c.redirect('/home', 303);
  await setHomeOn(c.env.DB, isOn);
  return c.redirect(`/home?notice=home-${isOn ? 'on' : 'off'}`, 303);
});

homeAdminRoutes.post('/home/about', async (c) => {
  const values = await readFields(c, ABOUT_FIELDS);
  const parsed = parseAbout(values);
  if (!parsed.ok) return showHome(c, { part: 'about', values, errors: parsed.errors });
  await saveAbout(c.env.DB, parsed.value);
  return c.redirect(partPath('about', 'home-saved'), 303);
});

homeAdminRoutes.post('/home/contact', async (c) => {
  const values = await readFields(c, CONTACT_FIELDS);
  const parsed = parseContact(values);
  if (!parsed.ok) return showHome(c, { part: 'contact', values, errors: parsed.errors });
  await saveContact(c.env.DB, parsed.value);
  return c.redirect(partPath('contact', 'home-saved'), 303);
});

homeAdminRoutes.post('/home/testimonials', async (c) => {
  const values = (await readForm(c)).getAll('testimonial');
  await setOnHome(
    c.env.DB,
    values.filter((value) => typeof value === 'string'),
  );
  return c.redirect(partPath('testimonials', 'home-saved'), 303);
});

homeAdminRoutes.post('/home/services', async (c) => {
  const form = await readForm(c);
  const services = readServices(form);
  const { tools } = await readFields(c, ['tools']);
  const error = checkServices(services, tools);
  if (error) {
    return showHome(c, { part: 'services', rows: services, values: { tools }, error });
  }
  await saveServices(c.env.DB, services, tools);
  return c.redirect(partPath('services', 'home-saved'), 303);
});

homeAdminRoutes.post('/home/experience', async (c) => {
  const steps = readSteps(await readForm(c));
  const error = checkSteps(steps);
  if (error) return showHome(c, { part: 'experience', rows: steps, error });
  await saveExperience(c.env.DB, steps);
  return c.redirect(partPath('experience', 'home-saved'), 303);
});

const PROJECTS = '/home/projects';
const HOME_PROJECT = `${PROJECTS}/${idParam('homeProjectId')}` as const;

// With the id of a finished project, or without one for work from outside Dayline.
homeAdminRoutes.post(PROJECTS, async (c) => {
  const { project, ...values } = await readFields(c, [...PROJECT_FIELDS, 'project']);
  const parsed = parseHomeProject(values);
  if (!parsed.ok) {
    return showHome(c, {
      part: 'projects',
      id: project || 'new',
      values,
      errors: parsed.errors,
    });
  }
  const id = await addHomeProject(c.env.DB, project || null, parsed.value);
  return id ? c.redirect(partPath('projects', 'home-saved', id), 303) : c.notFound();
});

homeAdminRoutes.post(HOME_PROJECT, async (c) => {
  const id = c.req.param('homeProjectId');
  const values = await readFields(c, PROJECT_FIELDS);
  const parsed = parseHomeProject(values);
  if (!parsed.ok) return showHome(c, { part: 'projects', id, values, errors: parsed.errors });
  const saved = await saveHomeProject(c.env.DB, id, parsed.value, values.noPicture !== 'on');
  if (!saved) return c.notFound();
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return c.redirect(partPath('projects', 'home-saved'), 303);
});

homeAdminRoutes.post(`${HOME_PROJECT}/remove`, async (c) => {
  if (!(await removeHomeProject(c.env.DB, c.req.param('homeProjectId')))) return c.notFound();
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return c.redirect(partPath('projects', 'home-removed'), 303);
});

/** Takes the picture itself as the body, like the upload of a file. */
async function upload(c: Context<AppEnv>, homeProjectId: string | null) {
  const size = Number(c.req.header('Content-Length'));
  if (!(size > 0)) return c.text('This file is empty.', 422);
  if (size > MAX_IMAGE_SIZE) return c.text('This picture is too large. The limit is 5 MB.', 413);
  const contents = await c.req.arrayBuffer();
  const type = imageTypeOf(contents);
  if (!type) return c.text('Use a JPEG, PNG, WebP or GIF picture.', 422);
  try {
    if (!(await savePicture(c.env, homeProjectId, type, contents))) return c.notFound();
  } catch (cause) {
    console.error('A picture for the home page was not stored.', cause);
    return c.text('There is no space for this picture now. Try again tomorrow.', 503);
  }
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return c.body(null, 201, {
    Location: homeProjectId
      ? partPath('projects', 'home-saved', homeProjectId)
      : partPath('about', 'home-saved'),
  });
}

homeAdminRoutes.post('/home/photo', (c) => upload(c, null));
homeAdminRoutes.post(`${HOME_PROJECT}/picture`, (c) => upload(c, c.req.param('homeProjectId')));

homeAdminRoutes.post('/home/photo/remove', async (c) => {
  await removePhoto(c.env.DB);
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return c.redirect(partPath('about', 'home-removed'), 303);
});

const OFFERS = '/home/offers';
const OFFER = `${OFFERS}/${idParam('offerId')}` as const;

async function readOffer(c: Context<AppEnv>) {
  const values = await readFields(c, OFFER_FIELDS);
  return { values, parsed: parseOffer(values, [...DAYLINE_TYPES, ...(await listTypes(c.env.DB))]) };
}

homeAdminRoutes.post(OFFERS, async (c) => {
  const { values, parsed } = await readOffer(c);
  if (!parsed.ok) {
    return showHome(c, { part: 'offers', id: 'new', values, errors: parsed.errors });
  }
  await addOffer(c.env.DB, parsed.value);
  return c.redirect(partPath('offers', 'home-saved'), 303);
});

homeAdminRoutes.post(OFFER, async (c) => {
  const id = c.req.param('offerId');
  const { values, parsed } = await readOffer(c);
  if (!parsed.ok) return showHome(c, { part: 'offers', id, values, errors: parsed.errors });
  const saved = await saveOffer(c.env.DB, id, parsed.value);
  return saved ? c.redirect(partPath('offers', 'home-saved'), 303) : c.notFound();
});

homeAdminRoutes.post(`${OFFER}/remove`, async (c) => {
  const removed = await removeOffer(c.env.DB, c.req.param('offerId'));
  return removed ? c.redirect(partPath('offers', 'home-removed'), 303) : c.notFound();
});
