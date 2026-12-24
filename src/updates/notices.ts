import type { Bindings } from '../env';
import { wordsFor } from '../i18n';
import { sendEmails } from '../lib/email';
import { createPersonalLinks } from '../links/repository';
import { toPlainText } from '../messages/text';
import { listReaders, type Project } from '../projects/repository';
import { createReplyAddresses, replyMarker } from '../replies/address';
import { customerLink, linkWarning } from '../share/link';
import { listProjectAgency } from '../team/repository';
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

/** Writes to each person who wants an email for every update and answer. */
async function writeToReaders(
  env: Bindings,
  { origin, project, update }: Subject,
  key: string,
  write: (t: ReturnType<typeof wordsFor>, link: string) => { subject: string; text: string },
): Promise<{ now: number; weekly: number }> {
  const all = await listReaders(env.DB, project.id);
  const readers = all.filter(({ weekly }) => !weekly);
  const ids = readers.map(({ id }) => id);
  const [replyTo, settings] = await Promise.all([
    createReplyAddresses(env, ids, update.id),
    createPersonalLinks(env, 'settings', ids),
  ]);
  const link = customerLink(origin, project, update.id);
  await sendEmails(
    env,
    readers.map(({ email, language }, index) => {
      const words = wordsFor(language);
      const { email: t } = words;
      const { subject, text } = write(words, link);
      const canReply = replyTo[index] !== undefined;
      const parts = [
        canReply && replyMarker(words),
        text,
        canReply && t.canReply,
        `${t.footer(env.AGENCY_NAME, project.name)}${linkWarning(project, words)}`,
        `${t.fewer}\n${origin}/emails/${settings[index]}`,
      ];
      return {
        to: email,
        replyTo: replyTo[index],
        subject,
        text: parts.filter(Boolean).join('\n\n'),
      };
    }),
    key,
  );
  return { now: readers.length, weekly: all.length - readers.length };
}

/**
 * Tells the people at the customer about a new update. Returns how many got an
 * email now, and how many will read it in their weekly summary.
 */
export const announceUpdate = (
  env: Bindings,
  subject: Subject,
  { body, authorName }: { body: string; authorName: string },
) => {
  const { project, update } = subject;
  const text = project.emailText ? `${update.title}\n\n${toPlainText(body)}` : update.title;
  return writeToReaders(env, subject, `update-${update.id}`, ({ email: t }, link) => ({
    subject: `${project.name}: ${update.title}`,
    text: `${t.update(authorName, project.name)}\n\n${text}\n\n${project.emailText ? t.updateTextLink : t.updateLink}\n${link}`,
  }));
};

interface NewComment {
  id: string;
  authorRole: 'agency' | 'customer';
  authorName: string;
}

/** Tells the owner and the team of the project about a customer's comment. */
async function writeToAgency(env: Bindings, subject: Subject, comment: NewComment) {
  const { origin, project, update } = subject;
  const { email: t } = wordsFor('en');
  const people = await listProjectAgency(env, project.id);
  const known = people.filter(({ id }) => id !== null);
  const addresses = await createReplyAddresses(
    env,
    known.map(({ id }) => id as string),
    update.id,
  );
  const replyTo = new Map(known.map(({ email }, index) => [email, addresses[index]]));
  const text = `${t.comment(comment.authorName, update.title, project.name)}\n\n${t.commentLink}\n${origin}/projects/${project.id}/updates/${update.id}`;
  await sendEmails(
    env,
    people.map(({ email }) => {
      const answer = replyTo.get(email);
      return {
        to: email,
        replyTo: answer,
        subject: t.commentSubject(project.name, comment.authorName),
        text: answer ? `${replyMarker(wordsFor('en'))}\n\n${text}\n\n${t.canReply}` : text,
      };
    }),
    `comment-${comment.id}`,
  );
}

/**
 * Tells the other side about a comment. Comments that follow each other closely
 * give one email, so that nobody can fill an inbox or use up the daily limit.
 */
export async function announceComment(
  env: Bindings,
  subject: Subject,
  comment: NewComment,
): Promise<void> {
  if (!(await isFirstOfBurst(env.DB, comment.id))) return;
  if (comment.authorRole === 'customer') return writeToAgency(env, subject, comment);
  const { project, update } = subject;
  await writeToReaders(env, subject, `comment-${comment.id}`, ({ email: t }, link) => ({
    subject: t.commentSubject(project.name, comment.authorName),
    text: `${t.comment(comment.authorName, update.title, project.name)}\n\n${t.commentLink}\n${link}`,
  }));
}
