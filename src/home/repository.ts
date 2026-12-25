import type { ImageType } from '../images/rules';
import { nowInSeconds } from '../lib/time';
import {
  type DateFacts,
  type Facts,
  factsOf,
  type OwnerTestimonial,
} from '../testimonials/repository';

export interface Service {
  name: string;
  text: string;
}

/** One step of the experience. */
export interface Step extends Service {
  /** As the owner typed it, such as "2014" or "Since 2022". */
  year: string;
}

export interface HomePage {
  isOn: boolean;
  title: string;
  intro: string;
  about: string;
  photoId: string | null;
  /** An email address or a link. */
  contact: string;
  place: string;
  spoken: string;
  workFrom: string;
  workTo: string;
  links: string;
  tools: string;
  services: Service[];
  experience: Step[];
}

type HomeRow = Omit<HomePage, 'isOn' | 'services' | 'experience'> & {
  isOn: number;
  services: string;
  experience: string;
};

export async function readHome(db: D1Database): Promise<HomePage> {
  const row = (await db
    .prepare(
      `SELECT is_on AS isOn, title, intro, about, photo_id AS photoId, contact, place, spoken,
              work_from AS workFrom, work_to AS workTo, links, tools, services, experience
       FROM home_page`,
    )
    .first<HomeRow>()) as HomeRow;
  return {
    ...row,
    isOn: row.isOn === 1,
    services: JSON.parse(row.services),
    experience: JSON.parse(row.experience),
  };
}

export const isHomeOn = async (db: D1Database): Promise<boolean> =>
  (await db.prepare('SELECT is_on FROM home_page').first('is_on')) === 1;

/** The page needs a title and a way to write to the owner before it can be public. */
export const canTurnOn = ({ title, contact }: HomePage) => title !== '' && contact !== '';

export const setHomeOn = (db: D1Database, isOn: boolean) =>
  db.prepare('UPDATE home_page SET is_on = ?').bind(Number(isOn)).run();

export const saveAbout = (
  db: D1Database,
  { title, intro, about }: Pick<HomePage, 'title' | 'intro' | 'about'>,
) =>
  db
    .prepare('UPDATE home_page SET title = ?, intro = ?, about = ?')
    .bind(title, intro, about)
    .run();

export const saveContact = (
  db: D1Database,
  page: Pick<HomePage, 'contact' | 'place' | 'spoken' | 'workFrom' | 'workTo' | 'links'>,
) =>
  db
    .prepare(
      `UPDATE home_page SET contact = ?, place = ?, spoken = ?, work_from = ?, work_to = ?,
         links = ?`,
    )
    .bind(page.contact, page.place, page.spoken, page.workFrom, page.workTo, page.links)
    .run();

export const saveServices = (db: D1Database, services: Service[], tools: string) =>
  db
    .prepare('UPDATE home_page SET services = ?, tools = ?')
    .bind(JSON.stringify(services), tools)
    .run();

export const saveExperience = (db: D1Database, steps: Step[]) =>
  db.prepare('UPDATE home_page SET experience = ?').bind(JSON.stringify(steps)).run();

export interface HomeProjectInput {
  title: string;
  text: string;
  year: string;
  isShown: boolean;
  isFirst: boolean;
  showClient: boolean;
}

export interface HomeProject extends HomeProjectInput {
  id: string;
  pictureId: string | null;
  /** The project in Dayline, for the owner. Null for work from outside. */
  project: { id: string; name: string; company: string; finishedOn: string | null } | null;
  facts: Facts | null;
}

interface HomeProjectRow {
  id: string;
  title: string;
  text: string;
  year: string;
  isShown: number;
  isFirst: number;
  showClient: number;
  pictureId: string | null;
  projectId: string | null;
  name: string | null;
  company: string | null;
  startDate: string | null;
  finishedOn: string | null;
}

/** With the first one at the top, and then the newest. */
export async function listHomeProjects(db: D1Database): Promise<HomeProject[]> {
  const [rows, dates] = (await db.batch([
    db.prepare(
      `SELECT home_projects.id, title, text, year, is_shown AS isShown, is_first AS isFirst,
              show_client AS showClient, picture_id AS pictureId, project_id AS projectId,
              projects.name, customers.name AS company, start_date AS startDate,
              finished_on AS finishedOn
       FROM home_projects LEFT JOIN projects ON projects.id = project_id
       LEFT JOIN customers ON customers.id = projects.customer_id
       ORDER BY is_first DESC, COALESCE(finished_on, year) DESC, home_projects.created_at DESC,
                home_projects.rowid DESC`,
    ),
    db.prepare(
      `SELECT project_id AS projectId, status, moved_from AS movedFrom, was_late AS wasLate
       FROM milestones WHERE project_id IN (SELECT project_id FROM home_projects)`,
    ),
  ])) as [D1Result<HomeProjectRow>, D1Result<DateFacts & { projectId: string }>];
  const datesOf = Map.groupBy(dates.results, ({ projectId }) => projectId);
  return rows.results.map(({ projectId, name, company, startDate, finishedOn, ...row }) => ({
    ...row,
    isShown: row.isShown === 1,
    isFirst: row.isFirst === 1,
    showClient: row.showClient === 1,
    project: projectId
      ? { id: projectId, name: name ?? '', company: company ?? '', finishedOn }
      : null,
    facts: projectId ? factsOf(startDate ?? '', finishedOn, datesOf.get(projectId) ?? []) : null,
  }));
}

export interface FinishedProject {
  id: string;
  name: string;
  company: string;
  finishedOn: string;
}

/** Finished projects that the owner did not write about yet. The newest first. */
export async function listOtherProjects(db: D1Database): Promise<FinishedProject[]> {
  const { results } = await db
    .prepare(
      `SELECT projects.id, projects.name, COALESCE(customers.name, '') AS company,
              finished_on AS finishedOn
       FROM projects LEFT JOIN customers ON customers.id = customer_id
       WHERE finished_on IS NOT NULL
         AND projects.id NOT IN
           (SELECT project_id FROM home_projects WHERE project_id IS NOT NULL)
       ORDER BY finished_on DESC, projects.rowid DESC`,
    )
    .all<FinishedProject>();
  return results;
}

/** Only one project is the first one. */
const onlyFirst = (db: D1Database, id: string) =>
  db.prepare('UPDATE home_projects SET is_first = 0 WHERE id <> ?').bind(id);

/** Returns null when the project is not finished, or is already in the list. */
export async function addHomeProject(
  db: D1Database,
  projectId: string | null,
  input: HomeProjectInput,
): Promise<string | null> {
  const id = crypto.randomUUID();
  const added = await db
    .prepare(
      `INSERT INTO home_projects
         (id, project_id, title, text, year, is_shown, is_first, show_client, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
       WHERE ?2 IS NULL OR EXISTS
         (SELECT 1 FROM projects WHERE id = ?2 AND finished_on IS NOT NULL)
       ON CONFLICT (project_id) DO NOTHING RETURNING id`,
    )
    .bind(
      id,
      projectId,
      input.title,
      input.text,
      input.year,
      Number(input.isShown),
      Number(input.isFirst),
      Number(input.showClient),
      nowInSeconds(),
    )
    .first();
  if (!added) return null;
  if (input.isFirst) await onlyFirst(db, id).run();
  return id;
}

export async function saveHomeProject(
  db: D1Database,
  id: string,
  input: HomeProjectInput,
  keepPicture: boolean,
): Promise<boolean> {
  const changed = await db
    .prepare(
      `UPDATE home_projects SET title = ?1, text = ?2, year = ?3, is_shown = ?4, is_first = ?5,
         show_client = ?6, picture_id = CASE WHEN ?7 THEN picture_id END,
         picture_type = CASE WHEN ?7 THEN picture_type END
       WHERE id = ?8 RETURNING id`,
    )
    .bind(
      input.title,
      input.text,
      input.year,
      Number(input.isShown),
      Number(input.isFirst),
      Number(input.showClient),
      Number(keepPicture),
      id,
    )
    .first();
  if (changed && input.isFirst) await onlyFirst(db, id).run();
  return changed !== null;
}

export async function removeHomeProject(db: D1Database, id: string): Promise<boolean> {
  const removed = await db
    .prepare('DELETE FROM home_projects WHERE id = ? RETURNING id')
    .bind(id)
    .first();
  return removed !== null;
}

/** The photo of the owner, or the picture of one project. The caller must empty the file trash. */
export async function savePicture(
  env: { DB: D1Database; FILES: KVNamespace },
  homeProjectId: string | null,
  type: ImageType,
  contents: ArrayBuffer,
): Promise<boolean> {
  const id = crypto.randomUUID();
  await env.FILES.put(id, contents);
  const statement = homeProjectId
    ? env.DB.prepare(
        'UPDATE home_projects SET picture_id = ?, picture_type = ? WHERE id = ? RETURNING id',
      ).bind(id, type, homeProjectId)
    : env.DB.prepare('UPDATE home_page SET photo_id = ?, photo_type = ? RETURNING id').bind(
        id,
        type,
      );
  const saved = await statement.first();
  if (!saved) await env.FILES.delete(id);
  return saved !== null;
}

export const removePhoto = (db: D1Database) =>
  db.prepare('UPDATE home_page SET photo_id = NULL, photo_type = NULL').run();

export interface HomePicture {
  type: ImageType;
  /** Everyone can see it on the page now. */
  isPublic: boolean;
}

export async function findPicture(db: D1Database, id: string): Promise<HomePicture | null> {
  const row = await db
    .prepare(
      `SELECT photo_type AS type, is_on AS isPublic FROM home_page WHERE photo_id = ?1
       UNION ALL
       SELECT picture_type, is_shown AND (SELECT is_on FROM home_page)
       FROM home_projects WHERE picture_id = ?1`,
    )
    .bind(id)
    .first<{ type: ImageType; isPublic: number }>();
  return row && { type: row.type, isPublic: row.isPublic === 1 };
}

export interface Offer {
  id: string;
  name: string;
  included: string[];
  /** Null for work without an end date, such as monthly support. */
  dayCount: number | null;
  price: string;
  typeId: string;
  isShown: boolean;
}

/** In the order in which the owner added them. */
export async function listOffers(db: D1Database): Promise<Offer[]> {
  const { results } = await db
    .prepare(
      `SELECT id, name, included, day_count AS dayCount, price, type_id AS typeId,
              is_shown AS isShown
       FROM offers ORDER BY created_at, rowid`,
    )
    .all<Omit<Offer, 'included' | 'isShown'> & { included: string; isShown: number }>();
  return results.map((row) => ({
    ...row,
    included: row.included.split('\n'),
    isShown: row.isShown === 1,
  }));
}

export const addOffer = (db: D1Database, offer: Omit<Offer, 'id'>) =>
  db
    .prepare(
      `INSERT INTO offers (id, name, included, day_count, price, type_id, is_shown, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      offer.name,
      offer.included.join('\n'),
      offer.dayCount,
      offer.price,
      offer.typeId,
      Number(offer.isShown),
      nowInSeconds(),
    )
    .run();

export async function saveOffer(
  db: D1Database,
  id: string,
  offer: Omit<Offer, 'id'>,
): Promise<boolean> {
  const changed = await db
    .prepare(
      `UPDATE offers SET name = ?, included = ?, day_count = ?, price = ?, type_id = ?, is_shown = ?
       WHERE id = ? RETURNING id`,
    )
    .bind(
      offer.name,
      offer.included.join('\n'),
      offer.dayCount,
      offer.price,
      offer.typeId,
      Number(offer.isShown),
      id,
    )
    .first();
  return changed !== null;
}

/** The projects that started from it stay as they are. */
export async function removeOffer(db: D1Database, id: string): Promise<boolean> {
  const removed = await db.prepare('DELETE FROM offers WHERE id = ? RETURNING id').bind(id).first();
  return removed !== null;
}

/** Only what the person allowed, and what the owner selected. */
export const isPublicTestimonial = (testimonial: OwnerTestimonial) =>
  testimonial.isOnHome && testimonial.permission !== 'private';
