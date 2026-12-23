import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppEnv } from '../env';
import { readPlan } from '../plan/repository';
import { Page } from '../ui/layout';
import { readNotice } from '../ui/notices';
import { type Markup, render } from '../ui/render';
import { listUpdates } from '../updates/repository';
import { todayIn } from './days';
import type { FailedForm } from './failed-form';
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

/** The project page, for a route that uses `withProject`. */
export async function showProject(c: Context<AppEnv>, failed?: FailedForm) {
  const { project } = c.var;
  const [plan, updates] = await Promise.all([
    readPlan(c.env.DB, project.id),
    listUpdates(c.env.DB, c.var.viewer, project.id),
  ]);
  const day = Number(c.req.query('day'));
  return showInProjects(
    c,
    project.name,
    <ProjectDetail
      project={project}
      plan={plan}
      updates={updates}
      viewer={c.var.viewer}
      today={todayIn(c.env.TIME_ZONE)}
      pickedDay={Number.isInteger(day) && day >= 1 && day <= project.dayCount ? day : null}
      failed={failed}
    />,
    failed ? 422 : 200,
  );
}
