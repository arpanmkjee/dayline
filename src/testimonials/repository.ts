import type { Viewer } from '../env';
import { en, type Words } from '../i18n';
import { nowInSeconds } from '../lib/time';
import type { Milestone } from '../plan/repository';
import { daysTaken } from '../projects/days';
import type { Project } from '../projects/repository';
import { resultOf } from '../projects/status';
import type { Permission } from './rules';

export interface Testimonial {
  id: string;
  personName: string;
  company: string;
  words: string;
  proposal: string | null;
  short: string | null;
  permission: Permission;
  /** When the person gave this permission, in seconds. */
  permissionAt: number;
}

const COLUMNS = `testimonials.id, person_name AS personName, company, words, proposal, short,
  permission, permission_at AS permissionAt`;

/** What the project page shows to a customer. */
export type TestimonialView =
  { kind: 'ask' } | { kind: 'sign in' } | { kind: 'given'; testimonial: Testimonial };

const findOwn = (db: D1Database, projectId: string, userId: string) =>
  db
    .prepare(`SELECT ${COLUMNS} FROM testimonials WHERE project_id = ? AND user_id = ?`)
    .bind(projectId, userId)
    .first<Omit<Testimonial, 'words'> & { words: string | null }>();

/**
 * Each person sees only their own words. The question comes when the project is
 * finished, and an answer of any kind ends it. A visitor with the public link
 * sees it until the first person at the customer has answered.
 */
export async function viewTestimonial(
  db: D1Database,
  project: Project,
  viewer: Viewer,
): Promise<TestimonialView | null> {
  if (viewer.role === 'agency') return null;
  const isAsked = project.finishedOn !== null && !project.archivedOn && project.customer !== null;
  if (!viewer.userId) {
    if (!isAsked) return null;
    const answered = await db
      .prepare('SELECT 1 FROM testimonials WHERE project_id = ? LIMIT 1')
      .bind(project.id)
      .first();
    return answered ? null : { kind: 'sign in' };
  }
  const own = await findOwn(db, project.id, viewer.userId);
  if (!own) return isAsked ? { kind: 'ask' } : null;
  const { words } = own;
  return words === null ? null : { kind: 'given', testimonial: { ...own, words } };
}

/**
 * Keeps the words and the permission of one person. New words end the shorter
 * text, because the person approved it for the earlier ones, and they are not on
 * the home page until the owner selects them again. Without words, the person
 * said no, or took everything back.
 */
export const saveTestimonial = (
  db: D1Database,
  projectId: string,
  userId: string,
  { words, permission }: { words: string | null; permission: Permission },
) =>
  db
    .prepare(
      `INSERT INTO testimonials
         (id, project_id, user_id, person_name, company, words, permission, permission_at, created_at)
       SELECT ?1, projects.id, users.id, users.name, customers.name, ?2, ?3, ?4, ?4
       FROM projects
       JOIN customers ON customers.id = projects.customer_id
       JOIN users ON users.id = ?5
       WHERE projects.id = ?6
       ON CONFLICT (project_id, user_id) DO UPDATE SET
         person_name = excluded.person_name,
         company = excluded.company,
         proposal = CASE WHEN words IS excluded.words THEN proposal END,
         short = CASE WHEN words IS excluded.words THEN short END,
         permission_at = CASE
           WHEN words IS excluded.words AND permission = excluded.permission THEN permission_at
           ELSE excluded.permission_at END,
         words = excluded.words,
         permission = excluded.permission,
         on_home = CASE
           WHEN words IS excluded.words AND excluded.permission <> 'private' THEN on_home
           ELSE 0 END`,
    )
    .bind(
      crypto.randomUUID(),
      words,
      words === null ? 'private' : permission,
      nowInSeconds(),
      userId,
      projectId,
    )
    .run();

/** False when the agency changed or removed the text that the person answers to. */
export async function answerProposal(
  db: D1Database,
  projectId: string,
  userId: string,
  proposal: string,
  isAccepted: boolean,
): Promise<boolean> {
  const changed = await db
    .prepare(
      `UPDATE testimonials SET short = CASE WHEN ?1 THEN proposal ELSE short END, proposal = NULL
       WHERE project_id = ?2 AND user_id = ?3 AND proposal = ?4 AND permission <> 'private'
       RETURNING id`,
    )
    .bind(Number(isAccepted), projectId, userId, proposal)
    .first();
  return changed !== null;
}

/** For the owner: with the facts of the project. */
export interface OwnerTestimonial extends Testimonial {
  /** Null when this person has no access any more, so nobody can approve a shorter text. */
  userId: string | null;
  project: Pick<Project, 'id' | 'name' | 'startDate' | 'dayCount' | 'finishedOn'>;
  /** Null while the project is open. */
  facts: Facts | null;
  /** The owner selected it for the home page. */
  isOnHome: boolean;
}

type OwnerRow = Testimonial & {
  onHome: number;
  userId: string | null;
  projectId: string;
  projectName: string;
  startDate: string;
  dayCount: number | null;
  finishedOn: string | null;
};
export type DateFacts = Pick<Milestone, 'status' | 'movedFrom' | 'wasLate'>;
type DateRow = DateFacts & { projectId: string };

/** How a finished project went. Null while it is open. */
export interface Facts {
  days: number;
  kept: number;
  dates: number;
}

export function factsOf(
  startDate: string,
  finishedOn: string | null,
  dates: DateFacts[],
): Facts | null {
  if (!finishedOn) return null;
  const kept = dates.filter((date) => resultOf(date as Milestone) === 'kept').length;
  return { days: daysTaken(startDate, finishedOn), kept, dates: dates.length };
}

/** Such as "Finished in 21 days, 4 of 4 dates kept". Empty while the project is open. */
export const describeFacts = (facts: Facts | null, { home }: Words = en): string =>
  facts ? home.facts(facts.days, facts.kept, facts.dates) : '';

/** The newest first. For the owner only. */
export async function listTestimonials(db: D1Database): Promise<OwnerTestimonial[]> {
  const [rows, dates] = (await db.batch([
    db.prepare(
      `SELECT ${COLUMNS}, on_home AS onHome, user_id AS userId, projects.id AS projectId,
              projects.name AS projectName, start_date AS startDate, day_count AS dayCount, finished_on AS finishedOn
       FROM testimonials JOIN projects ON projects.id = project_id
       WHERE words IS NOT NULL ORDER BY testimonials.created_at DESC, testimonials.rowid DESC`,
    ),
    db.prepare(
      `SELECT project_id AS projectId, status, moved_from AS movedFrom, was_late AS wasLate
       FROM milestones WHERE project_id IN (SELECT project_id FROM testimonials)`,
    ),
  ])) as [D1Result<OwnerRow>, D1Result<DateRow>];
  const datesOf = Map.groupBy(dates.results, ({ projectId }) => projectId);
  return rows.results.map(
    ({ projectId, projectName, startDate, dayCount, finishedOn, onHome, ...testimonial }) => ({
      ...testimonial,
      isOnHome: onHome === 1,
      project: { id: projectId, name: projectName, startDate, dayCount, finishedOn },
      facts: factsOf(startDate, finishedOn, datesOf.get(projectId) ?? []),
    }),
  );
}

export const findTestimonial = async (db: D1Database, id: string) =>
  (await listTestimonials(db)).find((testimonial) => testimonial.id === id) ?? null;

/** Only while the person allows it. The text that they approved before stays until they answer. */
export async function proposeShort(db: D1Database, id: string, proposal: string): Promise<boolean> {
  const changed = await db
    .prepare(
      `UPDATE testimonials SET proposal = ? WHERE id = ? AND user_id IS NOT NULL
         AND words IS NOT NULL AND permission <> 'private' RETURNING id`,
    )
    .bind(proposal, id)
    .first();
  return changed !== null;
}

/** The testimonials on the home page. A private one never goes there. */
export const setOnHome = (db: D1Database, ids: string[]) =>
  db
    .prepare(
      `UPDATE testimonials
       SET on_home = permission <> 'private' AND id IN (SELECT value FROM json_each(?))
       WHERE words IS NOT NULL`,
    )
    .bind(JSON.stringify(ids))
    .run();

/** The row stays without its words, so that the person is not asked again. */
export async function removeTestimonial(db: D1Database, id: string): Promise<boolean> {
  const changed = await db
    .prepare(
      `UPDATE testimonials SET words = NULL, proposal = NULL, short = NULL, permission = 'private',
         on_home = 0
       WHERE id = ? AND words IS NOT NULL RETURNING id`,
    )
    .bind(id)
    .first();
  return changed !== null;
}
