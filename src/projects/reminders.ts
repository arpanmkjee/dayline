import { draftFor } from '../drafts/draft';
import type { Bindings } from '../env';
import { sendEmails } from '../lib/email';
import { readOrigin } from '../lib/origin';
import { createUpdate } from '../updates/repository';
import { dateOfDay, dayOfDate, hourIn, todayIn } from './days';

/** Reminders arrive in the morning at the agency, and never in the night. */
const FIRST_HOUR = 9;

interface QuietProject {
  id: string;
  name: string;
  start_date: string;
  last_update: string | null;
  repository: string | null;
  linearProject: string | null;
  /** A draft that waits for the agency. */
  draft_id: string | null;
  remind_after: number;
  reminded_on: string | null;
}

/** Projects that run, that a customer can see, and that had no update for too long. */
async function findQuietProjects(db: D1Database, today: string): Promise<QuietProject[]> {
  const { results } = await db
    .prepare(
      `SELECT id, name, start_date, remind_after, reminded_on, repository,
              linear_project AS linearProject,
              (SELECT id FROM updates WHERE project_id = projects.id AND published_at IS NULL
               ORDER BY created_at DESC, rowid DESC LIMIT 1) AS draft_id,
              (SELECT MAX(published_on) FROM updates WHERE project_id = projects.id) AS last_update
       FROM projects
       WHERE finished_on IS NULL AND archived_on IS NULL
         AND customer_id IN (SELECT id FROM customers WHERE archived_on IS NULL)
         AND remind_after > 0 AND start_date <= ?
       ORDER BY name`,
    )
    .bind(today)
    .all<QuietProject>();
  return results.filter(({ start_date, last_update, reminded_on, remind_after }) => {
    // The days count from the newest of these. ISO dates sort by time.
    const from = [start_date, last_update ?? '', reminded_on ?? ''].sort().at(-1) as string;
    return dateOfDay(from, remind_after + 1) <= today;
  });
}

const describe = (project: QuietProject, today: string, origin: string | null) => {
  const days = dayOfDate(project.last_update ?? project.start_date, today) - 1;
  const quiet = project.last_update ? `no update for ${days} days` : 'no update yet';
  const line = `${project.name}: ${quiet}`;
  if (!origin) return line;
  const updates = `${origin}/projects/${project.id}/updates`;
  return project.draft_id
    ? `${line}\nA draft is ready. Check it and publish it:\n${updates}/${project.draft_id}/edit`
    : `${line}\n${updates}/new`;
};

/** Each draft needs GitHub or Linear, and the model. The others get a link to an empty form. */
const MAX_DRAFTS = 8;

/**
 * Writes a draft for each project that has new work on GitHub or in Linear and no
 * draft yet. The agency only checks it. A draft that fails must not stop the
 * reminder.
 */
async function prepareDrafts(env: Bindings, projects: QuietProject[]): Promise<QuietProject[]> {
  const chosen = projects
    .filter(({ repository, linearProject, draft_id }) => (repository || linearProject) && !draft_id)
    .slice(0, MAX_DRAFTS);
  const ids = new Map<string, string>();
  for (const project of chosen) {
    try {
      const { draft } = await draftFor(env, project, '', 'en');
      if (!draft) continue;
      const { title, body } = draft;
      const input = { title: title || 'New work on your project', body };
      ids.set(project.id, await createUpdate(env.DB, project.id, input, null, env.OWNER_NAME));
    } catch (cause) {
      console.error(`There is no draft for ${project.name}.`, cause);
    }
  }
  return projects.map((project) => ({
    ...project,
    draft_id: ids.get(project.id) ?? project.draft_id,
  }));
}

/** The addresses of the team members on these projects, with their projects. */
async function findTeamOf({ DB, OWNER_EMAIL }: Bindings, projects: QuietProject[]) {
  const { results } = await DB.prepare(
    `SELECT email, json_group_array(project_id) AS ids FROM project_team
     JOIN users ON users.id = project_team.user_id
     WHERE project_id IN (SELECT value FROM json_each(?)) AND email <> ?
     GROUP BY users.id`,
  )
    .bind(JSON.stringify(projects.map(({ id }) => id)), OWNER_EMAIL.trim())
    .all<{ email: string; ids: string }>();
  return new Map(results.map(({ email, ids }) => [email, JSON.parse(ids) as string[]]));
}

/**
 * Runs every hour. The owner gets one email that names every quiet project, and
 * each team member gets one for theirs. A project comes back
 * only after the same number of days again, and a failed email is tried again
 * in the next hour, because the day is saved after it.
 */
export async function sendReminders(env: Bindings, now = new Date()): Promise<void> {
  const hour = hourIn(env.TIME_ZONE, now);
  if (hour < FIRST_HOUR) return;
  const today = todayIn(env.TIME_ZONE, now);
  const found = await findQuietProjects(env.DB, today);
  if (found.length === 0) return;
  const quiet = await prepareDrafts(env, found);
  const origin = await readOrigin(env.DB);
  const emailFor = (to: string, projects: QuietProject[]) => ({
    to,
    subject:
      projects.length === 1
        ? `Time for an update on ${projects[0]?.name}`
        : `Time for an update on ${projects.length} projects`,
    text: `Your customers can see that nothing is new here:\n\n${projects
      .map((project) => describe(project, today, origin))
      .join(
        '\n\n',
      )}\n\nA short update is enough, also when nothing is finished yet.\nThe owner can change or stop this reminder with "Edit project".`,
  });
  const team = await findTeamOf(env, quiet);
  await sendEmails(
    env,
    [
      emailFor(env.OWNER_EMAIL, quiet),
      ...[...team].map(([email, ids]) =>
        emailFor(
          email,
          quiet.filter(({ id }) => ids.includes(id)),
        ),
      ),
    ],
    `reminder-${today}-${hour}`,
  );
  await env.DB.prepare(
    'UPDATE projects SET reminded_on = ? WHERE id IN (SELECT value FROM json_each(?))',
  )
    .bind(today, JSON.stringify(quiet.map(({ id }) => id)))
    .run();
}
