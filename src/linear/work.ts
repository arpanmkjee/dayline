import type { Bindings } from '../env';
import type { SourcePhase } from '../plan/source';
import { askLinear, linearId } from './client';

/** Dayline asks for no titles, people or priorities here, so it cannot show them. */
const MILESTONES = `query Phases($id: String!, $after: String) {
  project(id: $id) {
    projectMilestones(first: 100) { nodes { id name sortOrder targetDate } }
    issues(first: 250, after: $after, includeArchived: true,
           filter: { projectMilestone: { null: false } }) {
      nodes { projectMilestone { id } state { type } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

/** 2,000 issues. A wrong count is worse than none, so a larger project fails. */
const MAX_PAGES = 8;

interface MilestonePage {
  project: {
    projectMilestones: {
      nodes: { id: string; name: string; sortOrder: number; targetDate: string | null }[];
    };
    issues: {
      nodes: { projectMilestone: { id: string } | null; state: { type: string } }[];
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    };
  };
}

/** Work that nobody will do is not a part of the phase. Linear does not count it either. */
const NOT_COUNTED = ['triage', 'canceled', 'duplicate'];

/**
 * The milestones of a project in their order, with the number of their issues.
 * Linear archives finished issues after some time. They still count, or the
 * number of finished parts would go down.
 */
export async function readMilestones(env: Bindings, address: string): Promise<SourcePhase[]> {
  const states = new Map<string, string[]>();
  let after: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { project }: MilestonePage = await askLinear(env, MILESTONES, {
      id: linearId(address),
      after,
    });
    for (const { projectMilestone, state } of project.issues.nodes) {
      if (!projectMilestone || NOT_COUNTED.includes(state.type)) continue;
      const known = states.get(projectMilestone.id) ?? [];
      states.set(projectMilestone.id, [...known, state.type]);
    }
    if (!project.issues.pageInfo.hasNextPage) {
      return project.projectMilestones.nodes
        .toSorted((a, b) => a.sortOrder - b.sortOrder)
        .map(({ id, name, targetDate }) => {
          const types = states.get(id) ?? [];
          return {
            sourceId: id,
            title: name,
            endsOn: targetDate,
            done: types.filter((type) => type === 'completed').length,
            total: types.length,
            isStarted: types.includes('started'),
          };
        });
    }
    after = project.issues.pageInfo.endCursor;
  }
  throw new Error('The Linear project has too many issues to count.');
}

const FINISHED = `query Finished($id: String!, $since: DateTimeOrDuration!) {
  project(id: $id) {
    issues(first: 50, filter: { completedAt: { gt: $since } }) {
      nodes { title completedAt }
    }
  }
}`;

interface FinishedIssues {
  project: { issues: { nodes: { title: string; completedAt: string }[] } };
}

/** The titles of the issues that were finished since this time, the oldest first. Only the agency sees them, in a draft. */
export async function listFinishedIssues(
  env: Bindings,
  address: string,
  since: number,
): Promise<string[]> {
  const { project } = await askLinear<FinishedIssues>(env, FINISHED, {
    id: linearId(address),
    since: new Date(since * 1000).toISOString(),
  });
  return project.issues.nodes
    .toSorted((a, b) => a.completedAt.localeCompare(b.completedAt))
    .map(({ title }) => title.trim().slice(0, 200));
}
