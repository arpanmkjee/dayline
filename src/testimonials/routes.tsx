import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { wordsFor } from '../i18n';
import { readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { todayIn } from '../projects/days';
import { withArchivedProject } from '../projects/middleware';
import { showProject } from '../projects/page';
import { Page } from '../ui/layout';
import { type NoticeKey, readNotice } from '../ui/notices';
import { render } from '../ui/render';
import { announceTestimonial, askForShort, isLess, type TestimonialEvent } from './notices';
import { TestimonialPicture } from './picture';
import {
  answerProposal,
  findTestimonial,
  listTestimonials,
  proposeShort,
  removeTestimonial,
  saveTestimonial,
  viewTestimonial,
} from './repository';
import { isPermission, isShortened, MAX_WORDS } from './rules';
import { type FailedShort, TestimonialList } from './views';

const OWN = `/projects/${ID}/testimonial` as const;

const back = (c: Context<AppEnv>, notice?: NoticeKey) =>
  c.redirect(`/projects/${c.var.project.id}${notice ? `?notice=${notice}#testimonial` : ''}`, 303);

/** Tells the owner after the answer. An email that fails must not stop the customer. */
function announce(c: Context<AppEnv>, event: TestimonialEvent) {
  const { project, viewer } = c.var;
  c.executionCtx.waitUntil(
    announceTestimonial(c.env, new URL(c.req.url).origin, project, viewer.name, event).catch(
      (cause) => console.error('The email about a testimonial was not sent.', cause),
    ),
  );
}

/**
 * For the person at the customer who wrote it. They can take it back at any
 * time, so these routes also work in the archive.
 */
export const testimonialRoutes = new Hono<AppEnv>();

// The public link and an email lead here, so that the person signs in first.
testimonialRoutes.get(OWN, withArchivedProject, (c) =>
  c.redirect(`/projects/${c.var.project.id}#testimonial`, 303),
);

testimonialRoutes.post(OWN, withArchivedProject, async (c) => {
  const { project, viewer } = c.var;
  const view = await viewTestimonial(c.env.DB, project, viewer);
  if (!view || view.kind === 'sign in') return c.notFound();
  const before = view.kind === 'given' ? view.testimonial : null;
  const { words, use, action } = await readFields(c, ['words', 'use', 'action']);

  if (action === 'none') {
    const nothing = { words: null, permission: 'private' } as const;
    await saveTestimonial(c.env.DB, project.id, viewer.userId, nothing);
    if (before) announce(c, 'removed');
    return back(c, before ? 'testimonial-removed' : undefined);
  }
  if (!isPermission(use)) return c.notFound();
  const t = wordsFor(viewer.language);
  const error = !words
    ? t.testimonials.enter
    : words.length > MAX_WORDS
      ? t.updates.tooLong(MAX_WORDS)
      : undefined;
  if (error) {
    return showProject(c, {
      form: 'testimonial',
      values: { words, use },
      errors: { words: error },
    });
  }
  await saveTestimonial(c.env.DB, project.id, viewer.userId, { words, permission: use });
  if (!before) announce(c, 'new');
  else if (isLess(before.permission, use)) announce(c, 'less');
  else if (before.words !== words || before.permission !== use) announce(c, 'changed');
  return back(c, before ? 'testimonial-saved' : 'testimonial-thanks');
});

testimonialRoutes.post(`${OWN}/short`, withArchivedProject, async (c) => {
  const { project, viewer } = c.var;
  if (viewer.role !== 'customer') return c.notFound();
  const { short, answer } = await readFields(c, ['short', 'answer']);
  // Only a clear "yes", and only for the text that the person saw.
  const isAccepted = answer === 'yes';
  const isKnown = await answerProposal(c.env.DB, project.id, viewer.userId, short, isAccepted);
  if (!isKnown) return back(c);
  announce(c, isAccepted ? 'short' : 'full');
  return back(c, 'testimonial-saved');
});

/** What the owner does with them. No route changes the words or the permission. */
export const testimonialAdminRoutes = new Hono<AppEnv>();

const ONE = `/testimonials/${idParam('testimonialId')}` as const;

const show = async (c: Context<AppEnv>, failed?: FailedShort) =>
  render(
    c,
    <Page
      title="Testimonials"
      viewer={c.var.viewer}
      agencyName={c.env.AGENCY_NAME}
      current="testimonials"
      notice={readNotice(c.req.query('notice'))}
    >
      <TestimonialList
        testimonials={await listTestimonials(c.env.DB)}
        timeZone={c.env.TIME_ZONE}
        failed={failed}
      />
    </Page>,
    failed ? 422 : 200,
  );

testimonialAdminRoutes.get('/testimonials', (c) => show(c));

testimonialAdminRoutes.get(`${ONE}/picture`, async (c) => {
  const testimonial = await findTestimonial(c.env.DB, c.req.param('testimonialId'));
  if (!testimonial || testimonial.permission === 'private') return c.notFound();
  return render(
    c,
    <Page
      title="Picture of a testimonial"
      viewer={c.var.viewer}
      agencyName={c.env.AGENCY_NAME}
      current="testimonials"
    >
      <TestimonialPicture
        testimonial={testimonial}
        permission={testimonial.permission}
        agencyName={c.env.AGENCY_NAME}
        today={todayIn(c.env.TIME_ZONE)}
      />
    </Page>,
  );
});

testimonialAdminRoutes.post(`${ONE}/short`, async (c) => {
  const testimonial = await findTestimonial(c.env.DB, c.req.param('testimonialId'));
  if (!testimonial?.userId || testimonial.permission === 'private') return c.notFound();
  const { short } = await readFields(c, ['short']);
  if (!isShortened(short, testimonial.words)) {
    const error = 'Only leave words out. Do not add, change or move a word.';
    return show(c, { id: testimonial.id, value: short, error });
  }
  if (!(await proposeShort(c.env.DB, testimonial.id, short))) return c.notFound();
  const { origin } = new URL(c.req.url);
  const { project, userId } = testimonial;
  const sent = await askForShort(c.env, origin, project, userId, short);
  return c.redirect(`/testimonials?notice=testimonial-short${sent ? '' : '-quiet'}`, 303);
});

testimonialAdminRoutes.post(`${ONE}/remove`, async (c) => {
  const removed = await removeTestimonial(c.env.DB, c.req.param('testimonialId'));
  return removed ? c.redirect('/testimonials?notice=testimonial-deleted', 303) : c.notFound();
});
