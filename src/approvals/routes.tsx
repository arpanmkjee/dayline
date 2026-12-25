import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { todayIn } from '../projects/days';
import { withProject } from '../projects/middleware';
import { showInProjects, showProject } from '../projects/page';
import type { NoticeKey } from '../ui/notices';
import { APPROVAL_FIELDS, parseApproval } from './form';
import { announceApproval, askForApproval } from './notices';
import { ApprovalRecords } from './records';
import {
  addApproval,
  approve,
  findApproval,
  listApprovalRecords,
  removeApproval,
} from './repository';

const APPROVALS = `/projects/${ID}/approvals` as const;
const APPROVAL = `${APPROVALS}/${idParam('approvalId')}` as const;

export const approvalRoutes = new Hono<AppEnv>();

// Emails link here. Opening the link approves nothing: the person signs in and
// clicks the button. Some programs open every link in an email.
approvalRoutes.get(APPROVAL, withProject, (c) =>
  c.redirect(`/projects/${c.var.project.id}#approvals`, 303),
);

/** Only for a customer who is signed in. The agency can never approve its own work. */
approvalRoutes.post(`${APPROVAL}/approve`, withProject, async (c) => {
  const { project, viewer } = c.var;
  const approval = await findApproval(c.env.DB, project.id, c.req.param('approvalId'));
  if (!approval || viewer.role !== 'customer') return c.notFound();
  // Somebody else at the customer can be faster. The first name stays.
  const day = todayIn(c.env.TIME_ZONE);
  const record = await approve(c.env.DB, project.id, approval.id, viewer.userId, day);
  if (record) {
    const { origin } = new URL(c.req.url);
    c.executionCtx.waitUntil(
      announceApproval(c.env, origin, project, record).catch((cause) =>
        console.error('The email about an approval was not sent.', cause),
      ),
    );
  }
  return c.redirect(`/projects/${project.id}?notice=approved#approvals`, 303);
});

/** The list of approvals, for the agency only. */
export const approvalAdminRoutes = new Hono<AppEnv>();

approvalAdminRoutes.post(APPROVALS, withProject, async (c) => {
  const { project } = c.var;
  const values = await readFields(c, APPROVAL_FIELDS);
  const parsed = parseApproval(values);
  if (!parsed.ok) return showProject(c, { form: 'approval', values, errors: parsed.errors });
  const id = await addApproval(c.env.DB, project.id, parsed.value);
  let notice: NoticeKey;
  try {
    const { origin } = new URL(c.req.url);
    const { title } = parsed.value;
    const readers = await askForApproval(c.env, origin, project, { id, title });
    if (readers.length === 0) notice = 'approval-added-unseen';
    else
      notice = readers.some(({ emails }) => emails.needs)
        ? 'approval-added'
        : 'approval-added-quiet';
  } catch (cause) {
    console.error('The email that asks for an approval was not sent.', cause);
    notice = 'approval-added-no-email';
  }
  return c.redirect(`/projects/${project.id}?notice=${notice}`, 303);
});

approvalAdminRoutes.post(`${APPROVAL}/remove`, withProject, async (c) => {
  const { project } = c.var;
  const removed = await removeApproval(c.env.DB, project.id, c.req.param('approvalId'));
  return removed
    ? c.redirect(`/projects/${project.id}?notice=approval-removed`, 303)
    : c.notFound();
});

/** The proof of every approval, for the owner only. There is no route that changes it. */
export const approvalRecordRoutes = new Hono<AppEnv>();

approvalRecordRoutes.get('/approvals', async (c) =>
  showInProjects(
    c,
    'Approval records',
    <ApprovalRecords records={await listApprovalRecords(c.env.DB)} timeZone={c.env.TIME_ZONE} />,
  ),
);
