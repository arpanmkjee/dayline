import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { emptyTrash } from '../files/trash';
import { readFields, readForm } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { withProject } from '../projects/middleware';
import { showProject } from '../projects/page';
import { announcePayment } from '../requests/notices';
import type { NoticeKey } from '../ui/notices';
import {
  parseFeature,
  parseFeatureChanges,
  parseLink,
  parseMilestone,
  parseMilestoneStatus,
  parseMove,
  parsePayment,
  parsePaymentStatus,
  parsePhase,
} from './form';
import {
  addFeature,
  addLink,
  addMilestone,
  addPayment,
  addPhase,
  changeFeatures,
  moveMilestone,
  movePhaseUp,
  removeFrom,
  savePhase,
  setMilestoneStatus,
  setPaymentAsked,
  setPaymentStatus,
} from './repository';
import { setPhaseHidden } from './source';

const PROJECT = `/projects/${ID}` as const;
const PAYMENT = `${PROJECT}/payments/${idParam('paymentId')}` as const;
const PHASE = `${PROJECT}/phases/${idParam('phaseId')}` as const;
const DATE = `${PROJECT}/dates/${idParam('dateId')}` as const;

/** Changes to the phases, the scope, the dates and the links, for the agency only. */
export const planRoutes = new Hono<AppEnv>();

const back = (c: Context<AppEnv>, notice: NoticeKey) =>
  c.redirect(`/projects/${c.var.project.id}?notice=${notice}`, 303);

planRoutes.post(`${PROJECT}/features`, withProject, async (c) => {
  const values = await readFields(c, ['title', 'phase']);
  const parsed = parseFeature(values);
  if (!parsed.ok) {
    return showProject(c, { form: 'feature', values, errors: parsed.errors });
  }
  await addFeature(c.env.DB, c.var.project.id, parsed.value);
  return back(c, 'feature-added');
});

planRoutes.post(`${PROJECT}/features/status`, withProject, async (c) => {
  const changes = parseFeatureChanges(await readForm(c));
  await changeFeatures(c.env.DB, c.var.project.id, changes);
  return back(c, 'features-saved');
});

planRoutes.post(`${PROJECT}/phases`, withProject, async (c) => {
  const values = await readFields(c, ['title', 'date']);
  const parsed = parsePhase(values);
  if (!parsed.ok) return showProject(c, { form: 'phase', values, errors: parsed.errors });
  await addPhase(c.env.DB, c.var.project.id, parsed.value);
  return back(c, 'phase-added');
});

planRoutes.post(PHASE, withProject, async (c) => {
  const id = c.req.param('phaseId');
  const { move, ...values } = await readFields(c, ['title', 'date', 'move']);
  const parsed = parsePhase(values);
  if (!parsed.ok) return showProject(c, { form: `phase-${id}`, values, errors: parsed.errors });
  if (!(await savePhase(c.env.DB, c.var.project.id, id, parsed.value))) return c.notFound();
  if (move === 'up') await movePhaseUp(c.env.DB, c.var.project.id, id);
  return back(c, 'phase-saved');
});

planRoutes.post(`${PHASE}/hidden`, withProject, async (c) => {
  const isHidden = (await readFields(c, ['hidden'])).hidden === 'yes';
  const changed = await setPhaseHidden(
    c.env.DB,
    c.var.project.id,
    c.req.param('phaseId'),
    isHidden,
  );
  return changed ? back(c, isHidden ? 'phase-hidden' : 'phase-shown') : c.notFound();
});

planRoutes.post(`${PHASE}/remove`, withProject, async (c) => {
  const id = c.req.param('phaseId');
  const removed = await removeFrom(c.env.DB, 'phases', c.var.project.id, id);
  return removed ? back(c, 'phase-removed') : c.notFound();
});

planRoutes.post(`${PROJECT}/dates`, withProject, async (c) => {
  const values = await readFields(c, ['title', 'kind', 'date']);
  const parsed = parseMilestone(values);
  if (!parsed.ok) {
    return showProject(c, { form: 'milestone', values, errors: parsed.errors });
  }
  await addMilestone(c.env.DB, c.var.project.id, parsed.value);
  return back(c, 'date-added');
});

planRoutes.post(`${DATE}/remove`, withProject, async (c) => {
  const id = c.req.param('dateId');
  const removed = await removeFrom(c.env.DB, 'milestones', c.var.project.id, id);
  return removed ? back(c, 'date-removed') : c.notFound();
});

planRoutes.post(`${DATE}/status`, withProject, async (c) => {
  const status = parseMilestoneStatus((await readFields(c, ['status'])).status);
  const id = c.req.param('dateId');
  if (!status || !(await setMilestoneStatus(c.env.DB, c.var.project.id, id, status))) {
    return c.notFound();
  }
  return back(c, `date-${status}`);
});

planRoutes.post(`${DATE}/move`, withProject, async (c) => {
  const id = c.req.param('dateId');
  const values = await readFields(c, ['date']);
  const parsed = parseMove(values);
  if (!parsed.ok) return showProject(c, { form: `move-${id}`, values, errors: parsed.errors });
  const moved = await moveMilestone(c.env.DB, c.var.project.id, id, parsed.value);
  return moved ? back(c, 'date-moved') : c.notFound();
});

planRoutes.post(`${PROJECT}/links`, withProject, async (c) => {
  const values = await readFields(c, ['title', 'kind', 'url']);
  const parsed = parseLink(values);
  if (!parsed.ok) {
    return showProject(c, { form: 'link', values, errors: parsed.errors });
  }
  await addLink(c.env.DB, c.var.project.id, parsed.value);
  return back(c, 'link-added');
});

planRoutes.post(`${PROJECT}/links/${idParam('linkId')}/remove`, withProject, async (c) => {
  const id = c.req.param('linkId');
  const removed = await removeFrom(c.env.DB, 'links', c.var.project.id, id);
  return removed ? back(c, 'link-removed') : c.notFound();
});

/** The payments and their status, for the owner only. */
export const paymentRoutes = new Hono<AppEnv>();

paymentRoutes.post(`${PROJECT}/payments`, withProject, async (c) => {
  const values = await readFields(c, ['kind', 'label', 'amount', 'url']);
  const parsed = parsePayment(values);
  if (!parsed.ok) return showProject(c, { form: 'payment', values, errors: parsed.errors });
  if (!(await addPayment(c.env.DB, c.var.project.id, parsed.value))) {
    const kind = 'This project already has a payment for the full amount. Remove that one first.';
    return showProject(c, { form: 'payment', values, errors: { kind } });
  }
  return back(c, 'payment-added');
});

paymentRoutes.post(`${PAYMENT}/status`, withProject, async (c) => {
  const status = parsePaymentStatus((await readFields(c, ['status'])).status);
  const id = c.req.param('paymentId');
  if (!status || !(await setPaymentStatus(c.env.DB, c.var.project.id, id, status))) {
    return c.notFound();
  }
  return back(c, `payment-${status}`);
});

paymentRoutes.post(`${PAYMENT}/asked`, withProject, async (c) => {
  const { project } = c.var;
  const id = c.req.param('paymentId');
  const isAsked = (await readFields(c, ['asked'])).asked === 'yes';
  const changed = await setPaymentAsked(c.env.DB, project.id, id, isAsked);
  if (!changed) return c.notFound();
  if (isAsked && changed.isNew) {
    c.executionCtx.waitUntil(
      announcePayment(c.env, new URL(c.req.url).origin, project, changed.label).catch((cause) =>
        console.error('The email about a payment was not sent.', cause),
      ),
    );
  }
  return back(c, isAsked ? 'payment-asked' : 'payment-not-asked');
});

paymentRoutes.post(`${PAYMENT}/remove`, withProject, async (c) => {
  const id = c.req.param('paymentId');
  const removed = await removeFrom(c.env.DB, 'payments', c.var.project.id, id);
  // Its invoice goes with it.
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return removed ? back(c, 'payment-removed') : c.notFound();
});
