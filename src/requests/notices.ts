import type { Bindings } from '../env';
import { wordsFor } from '../i18n';
import { sendEmails } from '../lib/email';
import { createPersonalLinks } from '../links/repository';
import { formatDate } from '../projects/days';
import { listReaders, type Project } from '../projects/repository';
import { customerLink, linkWarning } from '../share/link';
import { isFirstRequestOfBurst, type RequestInput } from './repository';

/**
 * Tells the customer what the agency needs. A list that is typed in one go gives
 * one email.
 */
export async function announceRequest(
  env: Bindings,
  origin: string,
  project: Project,
  { id, title, neededBy }: RequestInput & { id: string },
): Promise<void> {
  if (!(await isFirstRequestOfBurst(env.DB, id))) return;
  const readers = (await listReaders(env.DB, project.id)).filter(({ emails }) => emails.needs);
  if (readers.length === 0) return;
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
      const what = neededBy ? t.requestItem(title, formatDate(neededBy, words)) : title;
      return {
        to: email,
        subject: t.requestSubject(project.name, env.AGENCY_NAME),
        text: `${t.request(env.AGENCY_NAME, project.name)}\n\n${what}\n\n${t.requestLink}\n${customerLink(origin, project)}\n\n${t.footer(env.AGENCY_NAME, project.name)}${linkWarning(project, words)}\n\n${t.choose}\n${origin}/emails/${settings[index]}`,
      };
    }),
    `request-${id}`,
  );
}
