import type { Bindings } from '../env';
import { sendEmails } from '../lib/email';
import { formatDate } from '../projects/days';
import { listReaders, type Project } from '../projects/repository';
import { customerLink, linkWarning } from '../share/link';
import { isFirstRequestOfBurst, type RequestInput } from './repository';

/** Tells the customer what the agency needs. A list that is typed in one go gives one email. */
export async function announceRequest(
  env: Bindings,
  origin: string,
  project: Project,
  { id, title, neededBy }: RequestInput & { id: string },
): Promise<void> {
  if (!(await isFirstRequestOfBurst(env.DB, id))) return;
  const readers = await listReaders(env.DB, project.id);
  if (readers.length === 0) return;
  const what = neededBy ? `${title} (needed by ${formatDate(neededBy)})` : title;
  await sendEmails(
    env,
    readers.map(({ email }) => ({
      to: email,
      subject: `${project.name}: ${env.AGENCY_NAME} needs something from you`,
      text: `${env.AGENCY_NAME} needs this from you for "${project.name}":\n\n${what}\n\nThe complete list "Waiting for you" is here:\n${customerLink(origin, project)}\n\nYou get this email because ${env.AGENCY_NAME} works with you on "${project.name}".${linkWarning(project)}`,
    })),
    `request-${id}`,
  );
}
