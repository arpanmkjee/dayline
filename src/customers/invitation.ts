import type { Bindings } from '../env';
import { sendEmail } from '../lib/email';

/** Tells a person that they can sign in. Returns false when the email was not sent. */
export async function invite(
  env: Bindings,
  origin: string,
  { email, company }: { email: string; company: string },
): Promise<boolean> {
  try {
    await sendEmail(env, {
      to: email,
      subject: `${env.AGENCY_NAME} opened a project page for ${company}`,
      text: `${env.OWNER_NAME} from ${env.AGENCY_NAME} invites you to the project page of ${company}.\n\nThere you see where each project stands and what comes next, and you can ask questions:\n${origin}/projects\n\nSign in with this email address: ${email}\nYou get a code by email each time, so you need no password.\n\nIf you did not expect this email, you can ignore it.`,
    });
    return true;
  } catch (cause) {
    console.error('An invitation was not sent.', cause);
    return false;
  }
}
