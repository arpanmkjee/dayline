import type { Bindings } from '../env';
import { wordsFor } from '../i18n';
import { trySendEmail } from '../lib/email';

export interface Invitation {
  email: string;
  language: string | null;
  company: string;
}

/** Tells a person that they can sign in. Returns false when the email was not sent. */
export function invite(
  env: Bindings,
  origin: string,
  { email, language, company }: Invitation,
): Promise<boolean> {
  const { email: t } = wordsFor(language);
  return trySendEmail(env, {
    to: email,
    subject: t.invitationSubject(env.AGENCY_NAME, company),
    text: `${t.invitation(env.OWNER_NAME, env.AGENCY_NAME, company)}\n${origin}/projects\n\n${t.invitationSignIn(email)}`,
  });
}
