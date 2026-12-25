import type { Bindings } from '../env';
import { nowInSeconds } from '../lib/time';
import { savePhases } from '../plan/source';
import { readMilestones } from './work';

/** Each project needs one request or more, and the free plan allows 50 in one run. */
const MAX_PROJECTS = 20;

/** Fills the phases from Linear. It throws, and changes nothing, when Linear does not answer. */
export async function syncProject(
  env: Bindings,
  project: { id: string; linearProject: string },
): Promise<void> {
  const phases = await readMilestones(env, project.linearProject);
  // The owner can choose another project in Linear while this one answers.
  const isCurrent = await env.DB.prepare(
    'SELECT 1 FROM projects WHERE id = ? AND linear_project = ?',
  )
    .bind(project.id, project.linearProject)
    .first();
  if (!isCurrent) return;
  await savePhases(env.DB, project.id, phases);
  await env.DB.prepare('UPDATE projects SET source_read_at = ? WHERE id = ?')
    .bind(nowInSeconds(), project.id)
    .run();
}

/** Runs every hour, for the projects that still run. Those that waited longest are first. */
export async function syncLinear(env: Bindings): Promise<void> {
  if (!env.LINEAR_API_KEY) return;
  const { results } = await env.DB.prepare(
    `SELECT id, linear_project AS linearProject FROM projects
     WHERE linear_project IS NOT NULL AND finished_on IS NULL AND archived_on IS NULL
     ORDER BY source_read_at, id LIMIT ?`,
  )
    .bind(MAX_PROJECTS)
    .all<{ id: string; linearProject: string }>();
  for (const project of results) {
    try {
      await syncProject(env, project);
    } catch (cause) {
      // The customer keeps the last numbers, and the project page tells the agency.
      console.error(`Linear did not give the phases of project ${project.id}.`, cause);
    }
  }
}
