import type { Bindings } from '../env';

/**
 * The end of the address of a project, such as "online-shop-1a2b3c4d5e6f". Only
 * the last part finds the project, because its name can change.
 */
const ADDRESS =
  /^(?:https:\/\/)?linear\.app\/([\w-]{1,80})\/project\/((?:[^/?#\s]{1,200}-)?[0-9a-f]{12})(?:[/?#]\S*)?$/i;

/** Takes the address of any page of the project. Null when it is not one. */
export function parseLinearProject(value: string): string | null {
  const [, workspace, project] = value.match(ADDRESS) ?? [];
  return project ? `https://linear.app/${workspace}/project/${project}` : null;
}

export const linearId = (address: string) => address.slice(-12).toLowerCase();

interface Answer<T> {
  data?: T | null;
  errors?: { message: string }[];
}

/** Sends one query. It throws when Linear gives no access or no full answer. */
export async function askLinear<T>(
  env: Bindings,
  query: string,
  variables: Record<string, unknown>,
): Promise<T> {
  if (!env.LINEAR_API_KEY) throw new Error('LINEAR_API_KEY is missing.');
  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: env.LINEAR_API_KEY },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(8000),
  });
  const answer = (await response.json().catch(() => null)) as Answer<T> | null;
  if (!response.ok || !answer?.data || answer.errors?.length) {
    const reason = answer?.errors?.[0]?.message ?? 'no data';
    throw new Error(`Linear answered with status ${response.status}: ${reason}`);
  }
  return answer.data;
}
