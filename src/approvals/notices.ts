import type { Bindings } from '../env';
import { wordsFor } from '../i18n';
import { sendEmails } from '../lib/email';
import { toPlainText } from '../messages/text';
import { listReaders, type Project } from '../projects/repository';
import { listProjectAgency } from '../team/repository';
import { type ApprovalRecord, describeTime } from './repository';

/**
 * Asks each person at the customer. The link needs a sign-in. It also goes to
 * people with a weekly summary, because the agency waits for it. The details
 * stay behind the sign-in, like the text of an update. Returns how many people.
 */
export async function askForApproval(
  env: Bindings,
  origin: string,
  project: Project,
  { id, title }: { id: string; title: string },
): Promise<number> {
  const readers = await listReaders(env.DB, project.id);
  await sendEmails(
    env,
    readers.map(({ email, language }) => {
      const { email: t } = wordsFor(language);
      return {
        to: email,
        subject: t.approvalSubject(project.name, title),
        text: `${t.approval(env.AGENCY_NAME, project.name)}\n\n${title}\n\n${t.approvalLink}\n${origin}/projects/${project.id}/approvals/${id}\n\n${t.approvalQuestion}\n\n${t.footer(env.AGENCY_NAME, project.name)}`,
      };
    }),
    `approval-${id}`,
  );
  return readers.length;
}

/**
 * Sends the same complete copy of the record to everyone on both sides. It is
 * the proof outside Dayline, so it also has the text that was approved.
 */
export async function announceApproval(
  env: Bindings,
  origin: string,
  project: Project,
  record: ApprovalRecord,
): Promise<void> {
  const [agency, readers] = await Promise.all([
    listProjectAgency(env, project.id),
    listReaders(env.DB, project.id),
  ]);
  const people = [...agency.map(({ email }) => ({ email, language: null })), ...readers];
  const what = [record.title, toPlainText(record.details)].filter(Boolean).join('\n\n');
  await sendEmails(
    env,
    people.map(({ email, language }) => {
      const words = wordsFor(language);
      const { email: t } = words;
      const time = describeTime(record.approvedAt, env.TIME_ZONE, words);
      const person = `${record.personName} <${record.personEmail}>${words.comma}${record.company}`;
      return {
        to: email,
        subject: t.approvedSubject(project.name, record.title),
        text: `${t.approved(person, project.name, time)}\n\n${what}\n\n${t.approvedKeep}\n${t.approvedWrong}\n\n${origin}/projects/${project.id}\n${t.approvedRecord(record.id)}`,
      };
    }),
    `approved-${record.id}`,
  );
}
