import { type Context, Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { listApprovals } from '../approvals/repository';
import { readCookie } from '../auth/cookies';
import { findViewer } from '../auth/sessions';
import type { AppEnv } from '../env';
import { languageOf, wordsFor } from '../i18n';
import { sendImage } from '../images/routes';
import { randomKey } from '../lib/crypto';
import { readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { sendVideoPicture } from '../messages/routes';
import { askedPayments } from '../plan/payments';
import { readPlan } from '../plan/repository';
import { todayIn } from '../projects/days';
import { withArchivedProject } from '../projects/middleware';
import { pickedDay } from '../projects/page';
import { findSharedProject, findVisibleProject, setShareToken } from '../projects/repository';
import { ProjectDetail } from '../projects/views';
import { listRequests } from '../requests/repository';
import { listProjectTeam } from '../team/repository';
import { viewTestimonial } from '../testimonials/repository';
import { MessagePage, VisitorPage } from '../ui/layout';
import { render } from '../ui/render';
import { listUpdates } from '../updates/repository';
import { sharePath } from './link';
import { VISITOR } from './visitor';

const LINK = '/p/:token{[0-9a-f]{32}}' as const;

/** Finds the project of a public link. A link that is off looks like one that never existed. */
const withSharedProject = createMiddleware<AppEnv>(async (c, next) => {
  const project = await findSharedProject(c.env.DB, c.req.param('token') ?? '');
  if (!project) {
    const language = languageOf(c);
    const { deadLink, deadLinkText } = wordsFor(language).messages;
    return render(c, <MessagePage title={deadLink} text={deadLinkText} language={language} />, 404);
  }
  c.set('project', project);
  await next();
});

/** A customer who is signed in gets the page where they can also write. */
async function isSignedInCustomer(c: Context<AppEnv>): Promise<boolean> {
  const session = readCookie(c, 'dayline_session');
  const viewer = session ? await findViewer(c.env, session) : null;
  if (viewer?.role !== 'customer') return false;
  return (await findVisibleProject(c.env.DB, viewer, c.var.project.id)) !== null;
}

/** Reading with the public link. Nothing here can change a project. */
export const shareRoutes = new Hono<AppEnv>();

shareRoutes.get(LINK, withSharedProject, async (c) => {
  const { project } = c.var;
  const signInPath = `/projects/${project.id}`;
  if (await isSignedInCustomer(c)) return c.redirect(signInPath, 303);
  const [plan, requests, approvals, members, updates, testimonial] = await Promise.all([
    readPlan(c.env.DB, project.id),
    listRequests(c.env.DB, project.id),
    listApprovals(c.env.DB, project.id),
    listProjectTeam(c.env, project.id),
    listUpdates(c.env.DB, VISITOR, project.id),
    viewTestimonial(c.env.DB, project, VISITOR),
  ]);
  const language = languageOf(c);
  const end = <a href={signInPath}>{wordsFor(language).frame.signIn}</a>;
  return render(
    c,
    <VisitorPage title={project.name} language={language} end={end}>
      <ProjectDetail
        agencyName={c.env.AGENCY_NAME}
        project={project}
        plan={{ ...plan, payments: [] }}
        requests={requests}
        approvals={approvals}
        people={[c.env.OWNER_NAME, ...members.map(({ name }) => name)]}
        updates={updates}
        testimonial={testimonial}
        viewer={VISITOR}
        today={todayIn(c.env.TIME_ZONE)}
        pickedDay={pickedDay(c, project)}
        shared={{
          path: c.req.path,
          hasPayment: plan.payments.length > 0,
          asksPayment: askedPayments(plan.payments).length > 0,
        }}
      />
    </VisitorPage>,
  );
});

// Emails link here, because some email programs drop the part after a "#".
shareRoutes.get(`${LINK}/updates/${idParam('updateId')}`, withSharedProject, (c) =>
  c.redirect(`${sharePath(c.req.param('token'))}#update-${c.req.param('updateId')}`, 303),
);

shareRoutes.get(`${LINK}/images/${idParam('imageId')}`, withSharedProject, (c) =>
  sendImage(c, VISITOR, c.req.param('imageId')),
);

shareRoutes.get(`${LINK}/videos/:provider/:videoId`, withSharedProject, (c) =>
  sendVideoPicture(c, c.req.param('provider'), c.req.param('videoId')),
);

/** The switch of the link, for the owner only. */
export const shareAdminRoutes = new Hono<AppEnv>();

// This also works in the archive, because an archived project can still be read.
shareAdminRoutes.post(`/projects/${ID}/link`, withArchivedProject, async (c) => {
  const { id } = c.var.project;
  const { status } = await readFields(c, ['status']);
  // Only a clear "on" or "new" opens the project.
  const isOn = status === 'on' || status === 'new';
  await setShareToken(c.env.DB, id, isOn ? randomKey() : null);
  return c.redirect(`/projects/${id}?notice=public-link-${isOn ? status : 'off'}`, 303);
});
