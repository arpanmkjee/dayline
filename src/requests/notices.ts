import type { Bindings } from '../env';
import { wordsFor } from '../i18n';
import { sendEmails } from '../lib/email';
import { formatDate } from '../projects/days';
import { listReaders, type Project } from '../projects/repository';
import { customerLink, linkWarning } from '../share/link';
import { isFirstRequestOfBurst, type RequestInput } from './repository';

/**
 * Tells the customer what the agency needs. A list that is typed in one go gives
 * one email. It also goes to people with a weekly summary, because it cannot wait.
 */
export async function announceRequest(
  env: Bindings,
  origin: string,
  project: Project,
  { id, title, neededBy }: RequestInput & { id: string },
): Promise<void> {
  if (!(await isFirstRequestOfBurst(env.DB, id))) return;
  const readers = await listReaders(env.DB, project.id);
  if (readers.length === 0) return;
  await sendEmails(
    env,
    readers.map(({ email, language }) => {
      const words = wordsFor(language);
      const { email: t } = words;
      const what = neededBy ? t.requestItem(title, formatDate(neededBy, words)) : title;
      return {
        to: email,
        subject: t.requestSubject(project.name, env.AGENCY_NAME),
        text: `${t.request(env.AGENCY_NAME, project.name)}\n\n${what}\n\n${t.requestLink}\n${customerLink(origin, project)}\n\n${t.footer(env.AGENCY_NAME, project.name)}${linkWarning(project, words)}`,
      };
    }),
    `request-${id}`,
  );
}
