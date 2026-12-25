import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { listApprovals } from '../approvals/repository';
import type { AppEnv } from '../env';
import { readPlan } from '../plan/repository';
import { listProblems } from '../problems/repository';
import { listRequests } from '../requests/repository';
import { listProjectTeam, listTeam } from '../team/repository';
import { viewTestimonial } from '../testimonials/repository';
import { Page } from '../ui/layout';
import { readNotice } from '../ui/notices';
import { type Markup, render } from '../ui/render';
import { listUpdates } from '../updates/repository';
import { todayIn } from './days';
import type { FailedForm } from './failed-form';
import type { Project } from './repository';
import { ProjectDetail } from './views';

/** Renders a page of the projects area. */
export const showInProjects = (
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

/** Far enough for any project without an end date. */
const LAST_DAY = 36_500;

/** The day that the person picked on the line, if any. */
export function pickedDay(c: Context<AppEnv>, { dayCount }: Project): number | null {
  const day = Number(c.req.query('day'));
  return Number.isInteger(day) && day >= 1 && day <= (dayCount ?? LAST_DAY) ? day : null;
}

/** The project page, for a route that uses `withProject`. */
export async function showProject(c: Context<AppEnv>, failed?: FailedForm) {
  const { project, viewer } = c.var;
  const isOwner = viewer.role === 'agency' && viewer.isOwner;
  const [plan, requests, approvals, members, team, updates, problems, testimonial] =
    await Promise.all([
      readPlan(c.env.DB, project.id),
      listRequests(c.env.DB, project.id),
      listApprovals(c.env.DB, project.id),
      listProjectTeam(c.env, project.id),
      isOwner ? listTeam(c.env) : [],
      listUpdates(c.env.DB, c.var.viewer, project.id),
      project.showProblems ? listProblems(c.env.DB, project.id) : [],
      viewTestimonial(c.env.DB, project, viewer),
    ]);
  return showInProjects(
    c,
    project.name,
    <ProjectDetail
      agencyName={c.env.AGENCY_NAME}
      project={project}
      plan={plan}
      requests={requests}
      approvals={approvals}
      people={[c.env.OWNER_NAME, ...members.map(({ name }) => name)]}
      team={team}
      members={members}
      updates={updates}
      problems={problems}
      testimonial={testimonial}
      viewer={c.var.viewer}
      today={todayIn(c.env.TIME_ZONE)}
      pickedDay={pickedDay(c, project)}
      failed={failed}
      origin={new URL(c.req.url).origin}
    />,
    failed ? 422 : 200,
  );
}
