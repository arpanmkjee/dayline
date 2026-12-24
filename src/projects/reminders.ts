import type { Bindings } from '../env';
import { sendEmails } from '../lib/email';
import { readOrigin } from '../lib/origin';
import { dateOfDay, dayOfDate, hourIn, todayIn } from './days';

/** Reminders arrive in the morning at the agency, and never in the night. */
const FIRST_HOUR = 9;

interface QuietProject {
  id: string;
  name: string;
  start_date: string;
  last_update: string | null;
  remind_after: number;
  reminded_on: string | null;
}

/** Projects that run, that a customer can see, and that had no update for too long. */
async function findQuietProjects(db: D1Database, today: string): Promise<QuietProject[]> {
  const { results } = await db
    .prepare(
      `SELECT id, name, start_date, remind_after, reminded_on,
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
  return origin ? `${line}\n${origin}/projects/${project.id}/updates/new` : line;
};

/**
 * Runs every hour. One email names every quiet project. A project comes back
 * only after the same number of days again, and a failed email is tried again
 * in the next hour, because the day is saved after it.
 */
export async function sendReminders(env: Bindings, now = new Date()): Promise<void> {
  const hour = hourIn(env.TIME_ZONE, now);
  if (hour < FIRST_HOUR) return;
  const today = todayIn(env.TIME_ZONE, now);
  const quiet = await findQuietProjects(env.DB, today);
  if (quiet.length === 0) return;
  const origin = await readOrigin(env.DB);
  const list = quiet.map((project) => describe(project, today, origin)).join('\n\n');
  await sendEmails(
    env,
    [
      {
        to: env.OWNER_EMAIL,
        subject:
          quiet.length === 1
            ? `Time for an update on ${quiet[0]?.name}`
            : `Time for an update on ${quiet.length} projects`,
        text: `Your customers can see that nothing is new here:\n\n${list}\n\nA short update is enough, also when nothing is finished yet.\nYou can change or stop this reminder with "Edit project".`,
      },
    ],
    `reminder-${today}-${hour}`,
  );
  await env.DB.prepare(
    'UPDATE projects SET reminded_on = ? WHERE id IN (SELECT value FROM json_each(?))',
  )
    .bind(today, JSON.stringify(quiet.map(({ id }) => id)))
    .run();
}
