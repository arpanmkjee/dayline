import type { Bindings } from '../env';
import type { Words } from '../i18n';
import { createPersonalLinks } from '../links/repository';

/**
 * Each person gets an address of their own for each update, such as
 * reply+0123abcd@updates.example.com. The secret in it says who answers what.
 * Without a REPLY_ADDRESS there are none, and answers go to the owner.
 */
export async function createReplyAddresses(
  env: Bindings,
  userIds: string[],
  updateId: string,
): Promise<(string | undefined)[]> {
  const [name, domain] = env.REPLY_ADDRESS.trim().split('@');
  if (!name || !domain) return userIds.map(() => undefined);
  const tokens = await createPersonalLinks(env, 'reply', userIds, updateId);
  return tokens.map((token) => `${name}+${token}@${domain}`);
}

/** The secret in the address that an email was sent to. Mail programs can change the case. */
export const tokenIn = (address: string) =>
  /\+([0-9a-f]{32})@/.exec(address.toLowerCase())?.[1] ?? null;

/** These signs do not occur in normal text, so the marker is found in any language. */
export const MARKER = '##-';

/** The first line of an email. Everything below it in an answer is the old email. */
export const replyMarker = ({ email }: Words) => `${MARKER} ${email.replyAbove} -##`;
