import type { Bindings } from '../env';
import { wordsFor } from '../i18n';
import { sendEmail, trySendEmail } from '../lib/email';
import { createPersonalLinks } from '../links/repository';
import { listReaders, type Project } from '../projects/repository';
import type { Permission } from './rules';

export type TestimonialEvent = 'new' | 'changed' | 'less' | 'removed' | 'short' | 'full';

/** What the owner must know. The words of the customer are not in the email. */
const EVENTS: Record<TestimonialEvent, { what: string; note: string }> = {
  new: { what: 'wrote a testimonial', note: '' },
  changed: {
    what: 'changed a testimonial',
    note: 'If the words are new, they are not on your home page until you select them again.',
  },
  less: {
    what: 'changed the permission for a testimonial',
    note: 'You may now show less than before. If you used it in other places, please change it there too.',
  },
  removed: {
    what: 'took back a testimonial',
    note: 'If you used it in other places, please remove it there too.',
  },
  short: { what: 'approved your shorter text', note: '' },
  full: { what: 'did not approve your shorter text', note: 'The text from before stays.' },
};

const RANK: Record<Permission, number> = { full: 2, first: 1, private: 0 };

export const isLess = (before: Permission, after: Permission) => RANK[after] < RANK[before];

export const announceTestimonial = (
  env: Bindings,
  origin: string,
  project: Project,
  person: string,
  event: TestimonialEvent,
) => {
  const { what, note } = EVENTS[event];
  return sendEmail(env, {
    to: env.OWNER_EMAIL.trim(),
    subject: `${project.name}: ${person} ${what}`,
    text: `${person} ${what} on "${project.name}".${note && `\n\n${note}`}\n\nSee it here:\n${origin}/testimonials`,
  });
};

/** Asks the person about the shorter text. False when no email was sent. */
export async function askForShort(
  env: Bindings,
  origin: string,
  project: { id: string; name: string },
  userId: string,
  proposal: string,
): Promise<boolean> {
  const reader = (await listReaders(env.DB, project.id)).find(({ id }) => id === userId);
  if (!reader?.emails.needs) return false;
  const { email: t } = wordsFor(reader.language);
  const [settings] = await createPersonalLinks(env, 'settings', [userId]);
  return trySendEmail(env, {
    to: reader.email,
    subject: t.shorterSubject(env.AGENCY_NAME),
    text: `${t.shorter(env.AGENCY_NAME)}\n\n${proposal}\n\n${t.shorterLink}\n${origin}/projects/${project.id}/testimonial\n\n${t.footer(env.AGENCY_NAME, project.name)}\n\n${t.choose}\n${origin}/emails/${settings}`,
  });
}
