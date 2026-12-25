import type { Bindings } from '../env';
import { listFinishedIssues } from '../linear/work';
import { listNewWork } from './github';
import { type Draft, type DraftLanguage, writeDraft } from './writer';

interface DraftProject {
  id: string;
  name: string;
  repository: string | null;
  linearProject: string | null;
}

export interface DraftResult {
  /** Null when there is no note and no new work, so there is nothing to write about. */
  draft: Draft | null;
  /** The tools that gave no access, or did not answer. */
  closed: ('GitHub' | 'Linear')[];
}

/** Work since the newest published update, or since the project was added. */
const lastNews = async (db: D1Database, projectId: string) =>
  (await db
    .prepare(
      `SELECT COALESCE((SELECT MAX(published_at) FROM updates WHERE project_id = projects.id),
                       created_at) AS time
       FROM projects WHERE id = ?`,
    )
    .bind(projectId)
    .first<number>('time')) ?? 0;

/** Writes a draft from the note and the new work on GitHub and in Linear. It saves nothing. */
export async function draftFor(
  env: Bindings,
  project: DraftProject,
  note: string,
  language: DraftLanguage,
): Promise<DraftResult> {
  const { repository, linearProject } = project;
  const work: string[] = [];
  const closed: DraftResult['closed'] = [];
  const add = async (tool: 'GitHub' | 'Linear', read: (since: number) => Promise<string[]>) => {
    try {
      work.push(...(await read(await lastNews(env.DB, project.id))));
    } catch (cause) {
      console.error(`${tool} did not give the work of project ${project.id}.`, cause);
      closed.push(tool);
    }
  };
  if (repository) await add('GitHub', (since) => listNewWork(env, repository, since));
  if (linearProject) await add('Linear', (since) => listFinishedIssues(env, linearProject, since));
  const draft =
    note || work.length > 0
      ? await writeDraft(env, {
          projectName: project.name,
          note,
          work: [...new Set(work)],
          language,
        })
      : null;
  return { draft, closed };
}
