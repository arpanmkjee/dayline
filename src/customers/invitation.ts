import type { Bindings } from '../env';
import { wordsFor } from '../i18n';
import { trySendEmail } from '../lib/email';
import { sharePath } from '../share/link';

export interface Invitation {
  email: string;
  language: string | null;
  company: string;
}

/** The public link of the project, when the company has exactly one open project. */
async function findOnlyLink(db: D1Database, customerId: string): Promise<string | null> {
  const { results } = await db
    .prepare(
      'SELECT share_token FROM projects WHERE customer_id = ? AND archived_on IS NULL LIMIT 2',
    )
    .bind(customerId)
    .all<{ share_token: string | null }>();
  const token = results.length === 1 ? results[0]?.share_token : null;
  return token ? sharePath(token) : null;
}

/**
 * Tells a person that they have access. With one project and its public link,
 * they read it at once. Returns false when the email was not sent.
 */
export async function invite(
  env: Bindings,
  origin: string,
  { email, language, company }: Invitation,
  customerId?: string,
): Promise<boolean> {
  const link = customerId ? await findOnlyLink(env.DB, customerId) : null;
  const { email: t } = wordsFor(language);
  return trySendEmail(env, {
    to: email,
    subject: t.invitationSubject(env.AGENCY_NAME, company),
    text: `${t.invitation(env.OWNER_NAME, env.AGENCY_NAME, company)}\n${origin}${link ?? '/projects'}\n\n${link ? `${t.linkWarning}\n\n${t.invitationWrite(email)}` : t.invitationSignIn(email)}`,
  });
}
