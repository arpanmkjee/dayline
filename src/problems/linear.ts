import type { Bindings } from '../env';
import { readOrigin } from '../lib/origin';
import { nowInSeconds } from '../lib/time';
import { askLinear, linearId } from '../linear/client';
import { findVisibleProject } from '../projects/repository';
import type { ProblemState } from './repository';
import { changeProblemState } from './state';
import { titleOf } from './title';

/**
 * A report becomes an issue in the Linear project, and the state of the issue
 * comes back. The issue has the same id as the problem, so a report that is
 * sent twice can never give two issues. Customers see nothing of this.
 */
interface IssueState {
  state: { type: string };
  completedAt: string | null;
}

interface Issue extends IssueState {
  id: string;
  url: string;
}

const TARGET = `query ProblemTarget($project: String!, $ids: [ID!]!) {
  project(id: $project) { id teams(first: 1) { nodes { id } } }
  issues(first: 50, filter: { id: { in: $ids } }, includeArchived: true) {
    nodes { id url state { type } completedAt }
  }
}`;

const CREATE = `mutation ProblemCreate($input: IssueCreateInput!) {
  issueCreate(input: $input) { issue { id url state { type } completedAt } }
}`;

const STATES = `query ProblemStates($ids: [ID!]!) {
  issues(first: 200, filter: { id: { in: $ids } }, includeArchived: true) {
    nodes { id url state { type } completedAt }
  }
}`;

const FIRST_STATE = `query ProblemFirstState($id: String!) {
  issue(id: $id) {
    team { states(filter: { type: { eq: "unstarted" } }) { nodes { id position } } }
  }
}`;

const REOPEN = `mutation ProblemReopen($id: String!, $state: String!) {
  issueUpdate(id: $id, input: { stateId: $state }) { issue { state { type } completedAt } }
}`;

/** Changes also when an issue is finished, opened and finished again between two reads. */
const seen = ({ state, completedAt }: IssueState) => `${state.type} ${completedAt ?? ''}`.trim();

/** All other types, such as "canceled", need an answer that only the agency can write. */
const STATE_OF: Partial<Record<string, ProblemState>> = {
  triage: 'received',
  backlog: 'received',
  unstarted: 'received',
  started: 'in_progress',
  completed: 'fixed',
};

/** The free plan allows 50 outside requests in one run, also for all other jobs. */
const MAX_REPORTS = 5;
const MAX_PROJECTS = 5;
const MAX_CHANGES = 10;
const MAX_READ = 200;
/** An issue that is opened again some days later still counts. */
const FOLLOW_CLOSED = 30 * 24 * 60 * 60;

/** Sends the open reports of a project that are not in Linear yet. */
export async function sendReports(
  env: Bindings,
  origin: string,
  project: { id: string; linearProject: string | null },
): Promise<void> {
  if (!project.linearProject || !env.LINEAR_API_KEY) return;
  const { results: reports } = await env.DB.prepare(
    `SELECT problems.id, author_name AS reporter, body FROM problems
     JOIN problem_messages ON problem_id = problems.id AND is_report = 1
     WHERE project_id = ? AND issue_url IS NULL AND state IN ('received', 'in_progress')
     ORDER BY problems.rowid LIMIT ?`,
  )
    .bind(project.id, MAX_REPORTS)
    .all<{ id: string; reporter: string; body: string }>();
  if (reports.length === 0) return;
  const target = await askLinear<{
    project: { id: string; teams: { nodes: { id: string }[] } };
    issues: { nodes: Issue[] };
  }>(env, TARGET, { project: linearId(project.linearProject), ids: reports.map(({ id }) => id) });
  for (const { id, reporter, body } of reports) {
    // An earlier try can have reached Linear without its answer.
    let issue = target.issues.nodes.find((known) => known.id === id);
    if (!issue) {
      const input = {
        id,
        projectId: target.project.id,
        teamId: target.project.teams.nodes[0]?.id,
        // Linear refuses an empty title.
        title: titleOf(body) || 'Reported problem',
        description: `${body}\n\nReported by ${reporter} in Dayline: ${origin}/projects/${project.id}/problems/${id}`,
      };
      const made = await askLinear<{ issueCreate: { issue: Issue } }>(env, CREATE, { input });
      issue = made.issueCreate.issue;
    }
    await env.DB.prepare('UPDATE problems SET issue_url = ?, issue_seen = ? WHERE id = ?')
      .bind(issue.url, seen(issue), id)
      .run();
  }
}

/** The customer says that it is still a problem, so the issue goes back to the start. */
export async function reopenIssue(env: Bindings, problemId: string): Promise<void> {
  const url = await env.DB.prepare(
    `SELECT issue_url FROM problems JOIN projects ON projects.id = project_id
     WHERE problems.id = ? AND linear_project IS NOT NULL`,
  )
    .bind(problemId)
    .first<string>('issue_url');
  if (!url || !env.LINEAR_API_KEY) return;
  const { issue } = await askLinear<{
    issue: { team: { states: { nodes: { id: string; position: number }[] } } };
  }>(env, FIRST_STATE, { id: problemId });
  const [first] = issue.team.states.nodes.toSorted((a, b) => a.position - b.position);
  if (!first) return;
  const { issueUpdate } = await askLinear<{ issueUpdate: { issue: IssueState } }>(env, REOPEN, {
    id: problemId,
    state: first.id,
  });
  await env.DB.prepare('UPDATE problems SET issue_seen = ? WHERE id = ?')
    .bind(seen(issueUpdate.issue), problemId)
    .run();
}

/** Sends what did not arrive before, also the reports from before the connection. */
async function sendMissing(env: Bindings, origin: string) {
  const { results } = await env.DB.prepare(
    `SELECT id, linear_project AS linearProject FROM projects
     WHERE linear_project IS NOT NULL AND show_problems = 1 AND archived_on IS NULL
       AND EXISTS (SELECT 1 FROM problems WHERE project_id = projects.id
                   AND issue_url IS NULL AND state IN ('received', 'in_progress'))
     ORDER BY random() LIMIT ?`,
  )
    .bind(MAX_PROJECTS)
    .all<{ id: string; linearProject: string }>();
  for (const project of results) {
    try {
      await sendReports(env, origin, project);
    } catch (cause) {
      console.error(`Linear did not take the reports of project ${project.id}.`, cause);
    }
  }
}

/**
 * Brings back the states that changed in Linear. A state that the agency set in
 * Dayline stays until the issue changes. "Not in the scope" always stays.
 */
async function readStates(env: Bindings, origin: string) {
  const { results: known } = await env.DB.prepare(
    `SELECT problems.id, project_id AS projectId, state, issue_seen AS issueSeen FROM problems
     JOIN projects ON projects.id = project_id
     WHERE issue_url IS NOT NULL AND linear_project IS NOT NULL AND show_problems = 1
       AND archived_on IS NULL
       AND (state IN ('received', 'in_progress') OR (state = 'fixed' AND state_at > ?))
     ORDER BY state = 'fixed', state_at DESC LIMIT ?`,
  )
    .bind(nowInSeconds() - FOLLOW_CLOSED, MAX_READ)
    .all<{ id: string; projectId: string; issueSeen: string }>();
  if (known.length === 0) return;
  const { issues } = await askLinear<{ issues: { nodes: Issue[] } }>(env, STATES, {
    ids: known.map(({ id }) => id),
  });
  const byId = new Map(issues.nodes.map((issue) => [issue.id, issue]));
  const changed = known.flatMap(({ id, projectId, issueSeen }) => {
    const issue = byId.get(id);
    return issue && seen(issue) !== issueSeen ? [{ id, projectId, issue }] : [];
  });
  for (const { id, projectId, issue } of changed.slice(0, MAX_CHANGES)) {
    const everything = { role: 'agency', userId: '', isOwner: true } as const;
    const project = await findVisibleProject(env.DB, everything, projectId);
    const state = STATE_OF[issue.state.type];
    if (project && state) await changeProblemState(env, origin, project, id, state);
    await env.DB.prepare('UPDATE problems SET issue_seen = ? WHERE id = ?')
      .bind(seen(issue), id)
      .run();
  }
}

/** Runs every hour. */
export async function syncProblems(env: Bindings): Promise<void> {
  const origin = await readOrigin(env.DB);
  if (!env.LINEAR_API_KEY || !origin) return;
  await sendMissing(env, origin);
  await readStates(env, origin);
}
