import type { Bindings } from '../env';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export async function sendEmail(env: Bindings, email: Email): Promise<void> {
  if (env.EMAIL_MODE === 'log') {
    console.log(`Email to ${email.to}\nSubject: ${email.subject}\n\n${email.text}`);
    return;
  }
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error('Set RESEND_API_KEY and EMAIL_FROM to send emails.');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: env.EMAIL_FROM, ...email }),
  });
  if (!response.ok) throw new Error(`Resend refused the email with status ${response.status}.`);
}
