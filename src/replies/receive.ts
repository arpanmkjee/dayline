import PostalMime, { type Email } from 'postal-mime';
import type { Bindings } from '../env';
import { wordsFor } from '../i18n';
import { sendEmail } from '../lib/email';
import { readOrigin } from '../lib/origin';
import { findPersonalLink } from '../links/repository';
import { findVisibleProject } from '../projects/repository';
import { postComment } from '../updates/comment';
import { MAX_COMMENT } from '../updates/form';
import { isKnownEmail } from '../updates/repository';
import { tokenIn } from './address';
import { readReply } from './text';

/**
 * The text comes before the files, so the start of an email is enough. Large
 * files would need more computing time than the free plan gives.
 */
const MAX_READ = 512 * 1024;

/** The person gets these sentences back from their own mail server, in plain English. */
const PROBLEMS = {
  unknown: 'This address does not take answers any more. Please answer on the project page.',
  sender: 'Please answer from the email address that got the message.',
  empty: 'We found no text in this answer. Please write it above the old message.',
  long: `This answer is longer than ${MAX_COMMENT} characters. Please shorten it, or answer on the project page.`,
  closed: 'This project is archived, so nobody can write comments.',
} as const;

async function readStart(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const start = new Uint8Array(MAX_READ);
  let size = 0;
  for await (const chunk of stream) {
    const part = chunk.subarray(0, MAX_READ - size);
    start.set(part, size);
    size += part.byteLength;
    if (size === MAX_READ) break;
  }
  return start.subarray(0, size);
}

/** Out-of-office messages and other machines. An answer to them could go round forever. */
const isAutomatic = (message: ForwardableEmailMessage) => {
  const header = (name: string) => message.headers.get(name)?.trim().toLowerCase();
  const submitted = header('Auto-Submitted');
  return (
    !message.from ||
    /^(mailer-daemon|postmaster)@/i.test(message.from) ||
    (submitted !== undefined && !submitted.startsWith('no')) ||
    /^(bulk|junk|list|auto_reply)/.test(header('Precedence') ?? '') ||
    header('X-Autoreply') !== undefined ||
    header('X-Autorespond') !== undefined
  );
};

const hasFiles = ({ attachments }: Email) =>
  attachments.some(({ disposition, related }) => disposition === 'attachment' && !related);

/**
 * Turns an answer by email into a comment. Two things must be right: the secret
 * in the address, which only one person got, and the sender, whose mail server
 * Cloudflare checked. The person must still have access to the project.
 */
export async function receiveReply(message: ForwardableEmailMessage, env: Bindings): Promise<void> {
  if (isAutomatic(message)) return;
  const reject = (problem: keyof typeof PROBLEMS) => message.setReject(PROBLEMS[problem]);

  const token = tokenIn(message.to);
  const link = token ? await findPersonalLink(env, 'reply', token) : null;
  if (!link?.projectId || !link.updateId) return reject('unknown');
  const { viewer, email: address, updateId } = link;
  const project = await findVisibleProject(env.DB, viewer, link.projectId);
  if (!project) return reject('unknown');

  const email = await PostalMime.parse(await readStart(message.raw));
  if (email.from?.address?.toLowerCase() !== address.toLowerCase()) return reject('sender');
  if (project.archivedOn) return reject('closed');
  const body = readReply(email);
  if (!body) return reject('empty');
  if (body.length > MAX_COMMENT) return reject('long');

  // Mail servers send an email again when they are not sure that it arrived.
  const emailId = email.messageId && `${viewer.userId}:${email.messageId.slice(0, 500)}`;
  if (emailId && (await isKnownEmail(env.DB, emailId))) return;
  const comment = await postComment(env, viewer, project, { updateId, body, emailId });
  if (!comment) return reject('unknown');

  const origin = await readOrigin(env.DB);
  if (!origin) return;
  await comment.announce(origin);
  if (!hasFiles(email)) return;
  const { email: t } = wordsFor(viewer.language);
  await sendEmail(env, {
    to: address,
    subject: t.notAddedFilesSubject(project.name),
    text: `${t.notAddedFiles}\n${origin}/projects/${project.id}/updates/${updateId}`,
  }).catch((cause) => console.error('The email about files was not sent.', cause));
}
