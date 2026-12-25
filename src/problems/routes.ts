import { type Context, Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { wordsFor } from '../i18n';
import { findImages, setImages } from '../images/repository';
import { readImageIds } from '../images/routes';
import { checkText, readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { checkComment } from '../messages/form';
import { todayIn } from '../projects/days';
import { withProject } from '../projects/middleware';
import { showProject } from '../projects/page';
import type { NoticeKey } from '../ui/notices';
import { MAX_COMMENT } from '../updates/form';
import { reopenIssue, sendReports } from './linear';
import { announceProblemMessage, announceReopened } from './notices';
import {
  addProblem,
  addProblemComment,
  findProblem,
  isProblemState,
  type NewProblemMessage,
  setProblemState,
} from './repository';
import { changeProblemState, type StateResult } from './state';

const PROBLEMS = `/projects/${ID}/problems` as const;
const PROBLEM = `${PROBLEMS}/${idParam('problemId')}` as const;

/** Without the switch, a project has no problems that anybody can open. */
const withSwitch = createMiddleware<AppEnv>(async (c, next) =>
  c.var.project.showProblems ? next() : c.notFound(),
);

const back = (c: Context<AppEnv>, problemId: string, notice?: NoticeKey) =>
  c.redirect(
    `/projects/${c.var.project.id}${notice ? `?notice=${notice}` : ''}#problem-${problemId}`,
    303,
  );

const messageFrom = (c: Context<AppEnv>, body: string): NewProblemMessage => {
  const { project, viewer } = c.var;
  return {
    authorRole: viewer.role,
    authorName: viewer.name,
    authorCompany: viewer.role === 'agency' ? c.env.AGENCY_NAME : (project.customer?.name ?? ''),
    userId: viewer.userId,
    body,
  };
};

/** Sends the emails after the answer. An email that fails must not stop the message. */
function announce(c: Context<AppEnv>, id: string, problemId: string, isReport: boolean) {
  const { project, viewer } = c.var;
  const message = { id, problemId, isReport, authorRole: viewer.role, authorName: viewer.name };
  c.executionCtx.waitUntil(
    announceProblemMessage(c.env, new URL(c.req.url).origin, project, message).catch((cause) =>
      console.error('The email about a problem was not sent.', cause),
    ),
  );
}

/** The customer reports and comments. The agency can also add what it heard on the phone. */
export const problemRoutes = new Hono<AppEnv>();

// The public link leads here, so that the visitor signs in before they report.
problemRoutes.get(PROBLEMS, withProject, withSwitch, (c) =>
  c.redirect(`/projects/${c.var.project.id}#report-problem`, 303),
);

// Emails link here, because an address with a "#" gets lost during sign-in.
problemRoutes.get(PROBLEM, withProject, withSwitch, (c) => back(c, c.req.param('problemId')));

problemRoutes.post(PROBLEMS, withProject, withSwitch, async (c) => {
  const { project, viewer } = c.var;
  const t = wordsFor(viewer.language);
  const values = await readFields(c, ['problem']);
  const images = await findImages(c.env.DB, viewer, project.id, await readImageIds(c));
  // A picture alone does not say what is wrong.
  const error = values.problem
    ? checkComment(values.problem, images, MAX_COMMENT, t)
    : t.problems.enter;
  if (error) return showProject(c, { form: 'problem', images, values, errors: { problem: error } });
  const report = messageFrom(c, values.problem);
  const day = todayIn(c.env.TIME_ZONE);
  const { id, messageId } = await addProblem(c.env.DB, project.id, report, day);
  const ids = images.map((image) => image.id);
  await setImages(c.env.DB, viewer, project.id, { problemMessageId: messageId }, ids);
  announce(c, messageId, id, true);
  // The next hour tries again when Linear does not answer now.
  c.executionCtx.waitUntil(
    sendReports(c.env, new URL(c.req.url).origin, project).catch((cause) =>
      console.error('A report did not arrive in Linear.', cause),
    ),
  );
  return back(c, id, viewer.role === 'agency' ? 'problem-added' : 'problem-reported');
});

problemRoutes.post(`${PROBLEM}/comments`, withProject, withSwitch, async (c) => {
  const { project, viewer } = c.var;
  const problemId = c.req.param('problemId');
  const values = await readFields(c, ['comment']);
  const images = await findImages(c.env.DB, viewer, project.id, await readImageIds(c));
  const error = checkComment(values.comment, images, MAX_COMMENT, wordsFor(viewer.language));
  if (error) {
    const form = `problem-${problemId}` as const;
    return showProject(c, { form, images, values, errors: { comment: error } });
  }
  const comment = messageFrom(c, values.comment);
  const messageId = await addProblemComment(c.env.DB, project.id, problemId, comment);
  if (!messageId) return c.notFound();
  const ids = images.map(({ id }) => id);
  await setImages(c.env.DB, viewer, project.id, { problemMessageId: messageId }, ids);
  announce(c, messageId, problemId, false);
  return back(c, problemId);
});

/** "Still a problem": the one change of the state that belongs to the customer. */
problemRoutes.post(`${PROBLEM}/reopen`, withProject, withSwitch, async (c) => {
  const { project, viewer } = c.var;
  const id = c.req.param('problemId');
  if (viewer.role !== 'customer') return c.notFound();
  if (!(await findProblem(c.env.DB, project.id, id))) return c.notFound();
  const day = todayIn(c.env.TIME_ZONE);
  const changed = await setProblemState(c.env.DB, project.id, id, 'received', day, 'fixed');
  if (!changed) return back(c, id);
  const { origin } = new URL(c.req.url);
  c.executionCtx.waitUntil(
    announceReopened(c.env, origin, project, {
      id,
      stateAt: changed.stateAt,
      person: viewer.name,
    }).catch((cause) => console.error('The email about a problem was not sent.', cause)),
  );
  c.executionCtx.waitUntil(
    reopenIssue(c.env, id).catch((cause) =>
      console.error('An issue in Linear was not opened again.', cause),
    ),
  );
  return back(c, id, 'problem-reopened');
});

/** Changes of the state, for the agency only. */
export const problemAdminRoutes = new Hono<AppEnv>();

const FIXED_NOTICES: Partial<Record<StateResult, NoticeKey>> = {
  emailed: 'problem-fixed',
  'nobody to email': 'problem-fixed-quiet',
  'email failed': 'problem-fixed-no-email',
};

problemAdminRoutes.post(`${PROBLEM}/state`, withProject, withSwitch, async (c) => {
  const { project } = c.var;
  const id = c.req.param('problemId');
  const { state, answer } = await readFields(c, ['state', 'answer']);
  if (!isProblemState(state) || !(await findProblem(c.env.DB, project.id, id))) {
    return c.notFound();
  }
  // The customer must learn why nobody will work on it.
  const error =
    state === 'out_of_scope' ? checkText(answer, 'a short answer', MAX_COMMENT) : undefined;
  if (error) {
    const form = `scope-${id}` as const;
    return showProject(c, { form, values: { answer }, errors: { answer: error } });
  }
  const { origin } = new URL(c.req.url);
  const result = await changeProblemState(c.env, origin, project, id, state);
  if (result === 'unchanged') return back(c, id);
  if (state === 'out_of_scope') {
    const messageId = await addProblemComment(c.env.DB, project.id, id, messageFrom(c, answer));
    if (messageId) announce(c, messageId, id, false);
    return back(c, id, 'problem-out-of-scope');
  }
  if (state === 'fixed') return back(c, id, FIXED_NOTICES[result]);
  return back(c, id, state === 'received' ? 'problem-received' : 'problem-in-progress');
});
