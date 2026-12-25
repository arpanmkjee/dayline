import type { Bindings } from '../env';
import { type Words, wordsFor } from '../i18n';
import { sendEmails } from '../lib/email';
import { createPersonalLinks } from '../links/repository';
import { formatDate, todayIn } from '../projects/days';
import { listReaders, type Project } from '../projects/repository';
import { listProjectAgency } from '../team/repository';
import { isFirstProblemMessageOfBurst, listParticipants } from './repository';

/**
 * These emails never contain the text of a report or a comment. Their links
 * need a sign-in, because the public link does not show problems.
 */
const linkTo = (origin: string, project: Project, problemId: string) =>
  `${origin}/projects/${project.id}/problems/${problemId}`;

/**
 * Writes to the people who reported the problem or wrote about it. When the
 * agency reported it, everybody at the customer counts. Returns how many
 * people get the email.
 */
async function writeToCustomer(
  env: Bindings,
  origin: string,
  project: Project,
  problemId: string,
  key: string,
  write: (words: Words) => { subject: string; text: string },
): Promise<number> {
  const [all, ids] = await Promise.all([
    listReaders(env.DB, project.id),
    listParticipants(env.DB, problemId),
  ]);
  const participants = all.filter(({ id }) => ids.includes(id));
  const readers = (participants.length > 0 ? participants : all).filter(
    ({ emails }) => emails.answers,
  );
  if (readers.length === 0) return 0;
  const settings = await createPersonalLinks(
    env,
    'settings',
    readers.map(({ id }) => id),
  );
  await sendEmails(
    env,
    readers.map(({ email, language }, index) => {
      const words = wordsFor(language);
      const { email: t } = words;
      const { subject, text } = write(words);
      return {
        to: email,
        subject,
        text: `${text}\n\n${t.footer(env.AGENCY_NAME, project.name)}\n\n${t.choose}\n${origin}/emails/${settings[index]}`,
      };
    }),
    key,
  );
  return readers.length;
}

interface Fixed {
  id: string;
  reporter: string;
  reportedOn: string;
  stateAt: number;
}

/** The time is in the key, because a problem can be fixed twice in one day. */
export const announceFixed = (
  env: Bindings,
  origin: string,
  project: Project,
  { id, reporter, reportedOn, stateAt }: Fixed,
) =>
  writeToCustomer(env, origin, project, id, `problem-fixed-${id}-${stateAt}`, (words) => {
    const { email: t } = words;
    const date = formatDate(reportedOn, words, todayIn(env.TIME_ZONE));
    return {
      subject: t.problemFixedSubject(project.name),
      text: `${t.problemFixed(reporter, date, project.name)}\n\n${t.problemFixedLink}\n${linkTo(origin, project, id)}`,
    };
  });

/** Tells the owner and the team of the project. Their emails are in English. */
async function writeToAgency(
  env: Bindings,
  project: Project,
  key: string,
  email: { subject: string; text: string },
) {
  const people = await listProjectAgency(env, project.id);
  await sendEmails(
    env,
    people.map(({ email: to }) => ({ to, ...email })),
    key,
  );
}

interface NewMessage {
  id: string;
  problemId: string;
  isReport: boolean;
  authorRole: 'agency' | 'customer';
  authorName: string;
}

/**
 * Tells the other side about a comment, and the agency about a report. Messages
 * that follow each other closely give one email. A report that the agency
 * writes itself gives none: the customer hears from it when it is fixed.
 */
export async function announceProblemMessage(
  env: Bindings,
  origin: string,
  project: Project,
  { id, problemId, isReport, authorRole, authorName }: NewMessage,
): Promise<void> {
  if (isReport && authorRole === 'agency') return;
  if (!(await isFirstProblemMessageOfBurst(env.DB, id))) return;
  const key = `problem-message-${id}`;
  const link = linkTo(origin, project, problemId);
  if (authorRole === 'customer') {
    const what = isReport ? 'reported a problem' : 'wrote a comment on a problem';
    return writeToAgency(env, project, key, {
      subject: `${project.name}: ${authorName} ${what}`,
      text: `${authorName} ${what} in "${project.name}".\n\nRead it and answer here:\n${link}`,
    });
  }
  await writeToCustomer(env, origin, project, problemId, key, ({ email: t }) => ({
    subject: t.commentSubject(project.name, authorName),
    text: `${t.problemComment(authorName, project.name)}\n\n${t.commentLink}\n${link}`,
  }));
}

/** Tells the agency that a fixed problem is still there. */
export const announceReopened = (
  env: Bindings,
  origin: string,
  project: Project,
  { id, stateAt, person }: { id: string; stateAt: number; person: string },
) =>
  writeToAgency(env, project, `problem-reopened-${id}-${stateAt}`, {
    subject: `${project.name}: still a problem`,
    text: `${person} opened a fixed problem in "${project.name}" again.\n\nSee it here:\n${linkTo(origin, project, id)}`,
  });
