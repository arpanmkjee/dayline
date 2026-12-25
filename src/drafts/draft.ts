import type { Bindings } from '../env';
import { listNewWork } from './github';
import { type Draft, type DraftLanguage, writeDraft } from './writer';

interface DraftProject {
  id: string;
  name: string;
  repository: string | null;
}

export interface DraftResult {
  /** Null when there is no note and no new work, so there is nothing to write about. */
  draft: Draft | null;
  /** GitHub gave no access, or did not answer. */
  isGitHubClosed: boolean;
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

/** Writes a draft from the note and the new work on GitHub. It saves nothing. */
export async function draftFor(
  env: Bindings,
  project: DraftProject,
  note: string,
  language: DraftLanguage,
): Promise<DraftResult> {
  let work: string[] = [];
  let isGitHubClosed = false;
  if (project.repository) {
    try {
      work = await listNewWork(env, project.repository, await lastNews(env.DB, project.id));
    } catch (cause) {
      console.error(`GitHub did not give the work of ${project.repository}.`, cause);
      isGitHubClosed = true;
    }
  }
  const draft =
    note || work.length > 0
      ? await writeDraft(env, { projectName: project.name, note, work, language })
      : null;
  return { draft, isGitHubClosed };
}
