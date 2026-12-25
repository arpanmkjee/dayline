import type { Viewer } from '../env';
import type { Image } from '../images/repository';
import { nowInSeconds } from '../lib/time';

export const PROBLEM_STATES = ['received', 'in_progress', 'fixed', 'out_of_scope'] as const;
export type ProblemState = (typeof PROBLEM_STATES)[number];

export const isProblemState = (value: string): value is ProblemState =>
  (PROBLEM_STATES as readonly string[]).includes(value);

/** The agency still has work with it. */
export const isOpen = ({ state }: Pick<Problem, 'state'>) =>
  state === 'received' || state === 'in_progress';

export interface ProblemMessage {
  authorRole: Viewer['role'];
  authorName: string;
  authorCompany: string;
  body: string;
  images: Image[];
}

export interface Problem {
  id: string;
  state: ProblemState;
  reportedOn: string;
  /** The day of the last change of the state. */
  stateOn: string;
  /** The issue in Linear. Only the agency may see it. */
  issueUrl: string | null;
  /** The report comes first, then the comments. There is always a report. */
  messages: ProblemMessage[];
}

export type NewProblemMessage = Omit<ProblemMessage, 'images'> & { userId: string };

type ProblemRow = Omit<Problem, 'messages'>;

const COLUMNS = 'id, state, reported_on AS reportedOn, state_on AS stateOn, issue_url AS issueUrl';

/**
 * Open problems first, the newest at the top. Then those that changed last.
 * The caller must have checked that the viewer can see the project. A visitor
 * with the public link must never get this list.
 */
export async function listProblems(db: D1Database, projectId: string): Promise<Problem[]> {
  const [problems, messages, images] = (await db.batch([
    db
      .prepare(
        `SELECT ${COLUMNS} FROM problems WHERE project_id = ?
         ORDER BY state IN ('fixed', 'out_of_scope'),
           CASE WHEN state IN ('fixed', 'out_of_scope') THEN state_at END DESC, rowid DESC`,
      )
      .bind(projectId),
    db
      .prepare(
        `SELECT problem_messages.id, problem_id AS problemId, author_role AS authorRole,
                author_name AS authorName, author_company AS authorCompany, body
         FROM problem_messages JOIN problems ON problems.id = problem_id
         WHERE project_id = ?
         ORDER BY is_report DESC, created_at, problem_messages.rowid`,
      )
      .bind(projectId),
    db
      .prepare(
        `SELECT id, name, problem_message_id AS messageId FROM images
         WHERE project_id = ? AND problem_message_id IS NOT NULL ORDER BY created_at, rowid`,
      )
      .bind(projectId),
  ])) as [
    D1Result<ProblemRow>,
    D1Result<Omit<ProblemMessage, 'images'> & { id: string; problemId: string }>,
    D1Result<Image & { messageId: string }>,
  ];
  const imagesOf = Map.groupBy(images.results, ({ messageId }) => messageId);
  const messagesOf = Map.groupBy(messages.results, ({ problemId }) => problemId);
  return problems.results.map((problem) => ({
    ...problem,
    messages: (messagesOf.get(problem.id) ?? []).map(({ id, problemId: _, ...message }) => ({
      ...message,
      images: imagesOf.get(id) ?? [],
    })),
  }));
}

const INSERT_MESSAGE = `INSERT INTO problem_messages
  (id, problem_id, is_report, author_role, author_name, author_company, body, created_at,
   user_id, customer_id)
  SELECT ?1, problems.id, ?2, ?3, ?4, ?5, ?6, ?7, ?8,
         CASE ?3 WHEN 'customer' THEN projects.customer_id END
  FROM problems JOIN projects ON projects.id = problems.project_id
  WHERE problems.id = ?9 AND projects.id = ?10
  RETURNING id`;

const messageStatement = (
  db: D1Database,
  projectId: string,
  problemId: string,
  message: NewProblemMessage,
  isReport: boolean,
) =>
  db
    .prepare(INSERT_MESSAGE)
    .bind(
      crypto.randomUUID(),
      Number(isReport),
      message.authorRole,
      message.authorName,
      message.authorCompany,
      message.body,
      nowInSeconds(),
      message.userId,
      problemId,
      projectId,
    );

/** Adds a problem with its report, and returns the ids of both. */
export async function addProblem(
  db: D1Database,
  projectId: string,
  report: NewProblemMessage,
  day: string,
): Promise<{ id: string; messageId: string }> {
  const id = crypto.randomUUID();
  const [, added] = (await db.batch([
    db
      .prepare(
        `INSERT INTO problems (id, project_id, reported_on, state_on, state_at)
         VALUES (?1, ?2, ?3, ?3, ?4)`,
      )
      .bind(id, projectId, day, nowInSeconds()),
    messageStatement(db, projectId, id, report, true),
  ])) as [D1Result, D1Result<{ id: string }>];
  return { id, messageId: added.results[0]?.id as string };
}

/** Returns the id of the comment, or null when the project has no such problem. */
export const addProblemComment = (
  db: D1Database,
  projectId: string,
  problemId: string,
  comment: NewProblemMessage,
) => messageStatement(db, projectId, problemId, comment, false).first<string>('id');

/** Without its messages. */
export const findProblem = (db: D1Database, projectId: string, id: string) =>
  db
    .prepare(`SELECT ${COLUMNS} FROM problems WHERE id = ? AND project_id = ?`)
    .bind(id, projectId)
    .first<ProblemRow>();

/** Returns null when the problem is not in the state `from`, or has the new state already. */
export const setProblemState = (
  db: D1Database,
  projectId: string,
  id: string,
  state: ProblemState,
  day: string,
  from: ProblemState | null = null,
) =>
  db
    .prepare(
      `UPDATE problems SET state = ?1, state_on = ?2, state_at = ?3
       WHERE id = ?4 AND project_id = ?5 AND state <> ?1 AND (?6 IS NULL OR state = ?6)
       RETURNING state_at AS stateAt, reported_on AS reportedOn,
         (SELECT author_name FROM problem_messages
          WHERE problem_id = problems.id AND is_report = 1) AS reporter`,
    )
    .bind(state, day, nowInSeconds(), id, projectId, from)
    .first<{ stateAt: number; reportedOn: string; reporter: string }>();

/** The customer people who reported the problem or wrote about it. */
export const listParticipants = async (db: D1Database, problemId: string) =>
  (
    await db
      .prepare(
        `SELECT DISTINCT user_id AS id FROM problem_messages
         WHERE problem_id = ? AND author_role = 'customer' AND user_id IS NOT NULL`,
      )
      .bind(problemId)
      .all<{ id: string }>()
  ).results.map(({ id }) => id);

const BURST = 10 * 60;

/**
 * False when the same side wrote about the same problem in the ten minutes
 * before. Reports that follow each other closely on one project count together.
 */
export async function isFirstProblemMessageOfBurst(
  db: D1Database,
  messageId: string,
): Promise<boolean> {
  const earlier = await db
    .prepare(
      `SELECT 1 FROM problem_messages AS new
       JOIN problems AS new_problem ON new_problem.id = new.problem_id
       JOIN problems AS other ON other.project_id = new_problem.project_id
       JOIN problem_messages AS earlier ON earlier.problem_id = other.id
        AND earlier.author_role = new.author_role
        AND earlier.rowid < new.rowid AND earlier.created_at > new.created_at - ?
       WHERE new.id = ?
         AND (other.id = new_problem.id OR (new.is_report = 1 AND earlier.is_report = 1))
       LIMIT 1`,
    )
    .bind(BURST, messageId)
    .first();
  return earlier === null;
}
