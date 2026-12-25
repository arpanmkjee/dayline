import type { Bindings } from '../env';
import { type Words, wordsFor } from '../i18n';
import { sendEmails } from '../lib/email';
import { createPersonalLinks } from '../links/repository';
import { paymentTitle } from '../plan/payments';
import { formatDate } from '../projects/days';
import { listReaders, type Project } from '../projects/repository';
import { customerLink, linkWarning } from '../share/link';
import { isFirstRequestOfBurst, type RequestInput } from './repository';

/** Writes to each person who wants an email about what the agency needs. */
async function announceNeed(
  env: Bindings,
  origin: string,
  project: Project,
  key: string,
  describe: (words: Words) => string,
): Promise<void> {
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
      return {
        to: email,
        subject: t.requestSubject(project.name, env.AGENCY_NAME),
        text: `${t.request(env.AGENCY_NAME, project.name)}\n\n${describe(words)}\n\n${t.requestLink}\n${customerLink(origin, project)}\n\n${t.footer(env.AGENCY_NAME, project.name)}${linkWarning(project, words)}\n\n${t.choose}\n${origin}/emails/${settings[index]}`,
      };
    }),
    key,
  );
}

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
  await announceNeed(env, origin, project, `request-${id}`, (words) =>
    neededBy ? words.email.requestItem(title, formatDate(neededBy, words)) : title,
  );
}

/** The amount is not in the email, because emails get forwarded. */
export const announcePayment = (env: Bindings, origin: string, project: Project, label: string) =>
  announceNeed(env, origin, project, `payment-${crypto.randomUUID()}`, (words) =>
    paymentTitle(label, words),
  );
