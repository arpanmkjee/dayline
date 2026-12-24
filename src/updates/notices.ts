import type { Bindings } from '../env';
import { sendEmails } from '../lib/email';
import { toPlainText } from '../messages/text';
import { listReaders, type Project } from '../projects/repository';
import { customerLink, linkWarning } from '../share/link';
import { listProjectTeam } from '../team/repository';
import { isFirstOfBurst } from './repository';

/**
 * The emails name the project and the update. The text stays behind the sign-in,
 * unless the agency chose for this project to email the text of its updates. The
 * text of a comment is never in an email.
 */
interface Subject {
  /** The address of the app, such as https://portal.example.com. */
  origin: string;
  project: Project;
  update: { id: string; title: string };
}

const agencyLink = ({ origin, project, update }: Subject) =>
  `${origin}/projects/${project.id}/updates/${update.id}`;

const readerLink = ({ origin, project, update }: Subject) =>
  customerLink(origin, project, update.id);

const footer = (env: Bindings, { project }: Subject) =>
  `You get this email because ${env.AGENCY_NAME} works with you on "${project.name}".${linkWarning(project)}`;

/** Tells every person at the customer about a new update. Returns how many people. */
export async function announceUpdate(
  env: Bindings,
  subject: Subject,
  { body, authorName }: { body: string; authorName: string },
): Promise<number> {
  const { project, update } = subject;
  const text = project.emailText ? `${update.title}\n\n${toPlainText(body)}` : update.title;
  const link = project.emailText
    ? 'Ask your questions here'
    : 'Read it and ask your questions here';
  const readers = await listReaders(env.DB, project.id);
  if (readers.length === 0) return 0;
  await sendEmails(
    env,
    readers.map(({ email }) => ({
      to: email,
      subject: `${project.name}: ${update.title}`,
      text: `${authorName} posted an update on "${project.name}":\n\n${text}\n\n${link}:\n${readerLink(subject)}\n\n${footer(env, subject)}`,
    })),
    `update-${update.id}`,
  );
  return readers.length;
}

/**
 * Tells the other side about a comment: the owner and the team of the project
 * about a customer's comment, and the customer about an answer. Comments that follow each other closely
 * give one email, so that nobody can fill an inbox or use up the daily limit.
 */
export async function announceComment(
  env: Bindings,
  subject: Subject,
  comment: { id: string; authorRole: 'agency' | 'customer'; authorName: string },
): Promise<void> {
  if (!(await isFirstOfBurst(env.DB, comment.id))) return;
  const { project, update } = subject;
  const toAgency = comment.authorRole === 'customer';
  const people = await (toAgency
    ? listProjectTeam(env, project.id)
    : listReaders(env.DB, project.id));
  const addresses = people.map(({ email }) => email);
  if (toAgency) addresses.unshift(env.OWNER_EMAIL);
  if (addresses.length === 0) return;
  const text = `${comment.authorName} wrote a comment on "${update.title}" in "${project.name}".\n\nRead it and answer here:\n${toAgency ? agencyLink(subject) : readerLink(subject)}`;
  await sendEmails(
    env,
    addresses.map((to) => ({
      to,
      subject: `${project.name}: new comment from ${comment.authorName}`,
      text: toAgency ? text : `${text}\n\n${footer(env, subject)}`,
    })),
    `comment-${comment.id}`,
  );
}
