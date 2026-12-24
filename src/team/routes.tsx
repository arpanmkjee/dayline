import { type Context, Hono } from 'hono';
import { parsePerson } from '../customers/form';
import type { AppEnv } from '../env';
import { trySendEmail } from '../lib/email';
import { readFields, readForm } from '../lib/form';
import { ID } from '../lib/id';
import { withProject } from '../projects/middleware';
import { Page } from '../ui/layout';
import { type NoticeKey, readNotice } from '../ui/notices';
import { render } from '../ui/render';
import {
  addTeamMember,
  findTeamMember,
  listTeam,
  removeTeamMember,
  setProjectTeam,
} from './repository';
import { type FailedMember, TeamPage } from './views';

const PROBLEMS = {
  owner: 'This is your own address. You are always on every project.',
  customer: 'This email address belongs to a customer. Use another one.',
  'already a member': 'This person is already in your team.',
};

/** The team of the agency, for the owner only. */
export const teamRoutes = new Hono<AppEnv>();

const show = async (c: Context<AppEnv>, failed?: FailedMember) =>
  render(
    c,
    <Page
      title="Team"
      viewer={c.var.viewer}
      agencyName={c.env.AGENCY_NAME}
      current="team"
      notice={readNotice(c.req.query('notice'))}
    >
      <TeamPage team={await listTeam(c.env)} failed={failed} />
    </Page>,
    failed ? 422 : 200,
  );

async function inviteAndGoBack(c: Context<AppEnv>, email: string, notice: NoticeKey) {
  const { AGENCY_NAME, OWNER_NAME } = c.env;
  const { origin } = new URL(c.req.url);
  const sent = await trySendEmail(c.env, {
    to: email,
    subject: `${OWNER_NAME} added you to the team of ${AGENCY_NAME}`,
    text: `${OWNER_NAME} added you to the team of ${AGENCY_NAME} in Dayline.\n\nHere you see the projects that you work on. You can write updates and answer customers:\n${origin}/projects\n\nSign in with this email address: ${email}\nYou get a code by email each time, so you need no password.\n\nIf you did not expect this email, you can ignore it.`,
  });
  return c.redirect(`/team?notice=${sent ? notice : 'invitation-not-sent'}`, 303);
}

teamRoutes.get('/team', (c) => show(c));

teamRoutes.post('/team', async (c) => {
  const values = await readFields(c, ['person', 'email']);
  const parsed = parsePerson(values);
  if (!parsed.ok) return show(c, { values, errors: parsed.errors });
  const added = await addTeamMember(c.env, parsed.value);
  if (added !== 'added') return show(c, { values, errors: { email: PROBLEMS[added] } });
  return inviteAndGoBack(c, parsed.value.email, 'team-added');
});

teamRoutes.post(`/team/${ID}/invite`, async (c) => {
  const member = await findTeamMember(c.env.DB, c.req.param('id'));
  return member ? inviteAndGoBack(c, member.email, 'invited') : c.notFound();
});

teamRoutes.post(`/team/${ID}/remove`, async (c) => {
  const removed = await removeTeamMember(c.env, c.req.param('id'));
  return removed ? c.redirect('/team?notice=team-removed', 303) : c.notFound();
});

teamRoutes.post(`/projects/${ID}/team`, withProject, async (c) => {
  const { id } = c.var.project;
  const members = (await readForm(c)).getAll('member').filter((value) => typeof value === 'string');
  await setProjectTeam(c.env.DB, id, members);
  return c.redirect(`/projects/${id}?notice=project-team-saved`, 303);
});
