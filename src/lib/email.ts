import type { Bindings } from '../env';
import { isExampleAddress } from './settings';

export interface Email {
  to: string;
  subject: string;
  text: string;
  /** Where an answer goes. Without it, answers go to the owner. */
  replyTo?: string;
}

/** The limit of Resend for one call. */
const MAX_BATCH = 100;

async function callResend(env: Bindings, path: string, body: unknown, key?: string) {
  const response = await fetch(`https://api.resend.com${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Resend refused the email with status ${response.status}.`);
}

/**
 * Sends each person their own email, so nobody sees the address of another
 * person. With a key, Resend sends the same emails only once in 24 hours.
 */
export async function sendEmails(env: Bindings, emails: Email[], key?: string): Promise<void> {
  if (env.EMAIL_MODE === 'log') {
    for (const { to, subject, text, replyTo } of emails) {
      const answers = replyTo ? `\nReply to: ${replyTo}` : '';
      console.log(`Email to ${to}\nSubject: ${subject}${answers}\n\n${text}`);
    }
    return;
  }
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error('Set RESEND_API_KEY and EMAIL_FROM to send emails.');
  }
  // The people in the demo data have addresses that cannot get email.
  const real = emails.filter(({ to }) => !isExampleAddress(to));
  // Nobody reads the address that sends, so an answer must never go there.
  const messages = real.map(({ replyTo, ...email }) => ({
    from: env.EMAIL_FROM,
    reply_to: replyTo ?? env.OWNER_EMAIL.trim(),
    ...email,
  }));
  for (let start = 0; start < messages.length; start += MAX_BATCH) {
    const batch = messages.slice(start, start + MAX_BATCH);
    await callResend(env, '/emails/batch', batch, key && `${key}/${start}`);
  }
}

export const sendEmail = (env: Bindings, email: Email) => sendEmails(env, [email]);

/** For an email that can be sent again by hand. Returns false when it was not sent. */
export async function trySendEmail(env: Bindings, email: Email): Promise<boolean> {
  try {
    await sendEmail(env, email);
    return true;
  } catch (cause) {
    console.error(`This email was not sent: ${email.subject}`, cause);
    return false;
  }
}
