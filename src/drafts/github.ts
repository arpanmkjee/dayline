import type { Bindings } from '../env';

/** More titles do not make a better draft of a short update. */
const MAX_COMMITS = 50;

interface Commit {
  author: { type?: string } | null;
  commit: { message: string };
}

/** Work that says nothing to a customer. */
const isNoise = (title: string) =>
  /^(merge (pull request|branch|remote)|bump |v?\d+\.\d+)/i.test(title);

/**
 * The titles of the new work on the main branch, the oldest first. Dayline
 * reads no code. It throws when GitHub gives no access.
 */
export async function listNewWork(
  env: Bindings,
  repository: string,
  since: number,
): Promise<string[]> {
  const url = new URL(`https://api.github.com/repos/${repository}/commits`);
  url.searchParams.set('since', new Date(since * 1000).toISOString());
  url.searchParams.set('per_page', String(MAX_COMMITS));
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Dayline',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(env.GITHUB_TOKEN ? { Authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}),
    },
    signal: AbortSignal.timeout(8000),
  });
  // A repository without any commit.
  if (response.status === 409) return [];
  if (!response.ok) throw new Error(`GitHub answered with status ${response.status}.`);
  const commits = (await response.json()) as Commit[];
  const titles = commits
    .filter(({ author }) => author?.type !== 'Bot')
    .map(({ commit }) => (commit.message.split('\n')[0] ?? '').trim().slice(0, 200))
    .filter((title) => title && !isNoise(title));
  return [...new Set(titles.toReversed())];
}
