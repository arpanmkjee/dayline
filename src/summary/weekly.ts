import type { Bindings } from '../env';
import { wordsFor } from '../i18n';
import { sendEmails } from '../lib/email';
import { readOrigin } from '../lib/origin';
import { nowInSeconds } from '../lib/time';
import { createPersonalLinks } from '../links/repository';
import { toPlainText } from '../messages/text';
import { IS_ASKED, paymentTitle } from '../plan/payments';
import { describePosition, formatDate, hourIn, todayIn, weekdayOf } from '../projects/days';
import { listVisibleProjects, type Project, readCardDetails } from '../projects/repository';
import { customerLink } from '../share/link';

/** Monday at 9:00 at the agency, or in the first hour after it that works. */
const WEEKDAY = 1;
const FIRST_HOUR = 9;

/** The free plan gives each run little computing time. The next hour takes the others. */
const MAX_PEOPLE = 25;

interface Person {
  id: string;
  email: string;
  language: string | null;
  /** The summary has everything since this time. */
  since: number;
}

interface News {
  updates: { title: string; body: string }[];
  answers: number;
  fixed: number;
  waiting: string[];
  /** The labels of the payments that the agency asks for. */
  payments: string[];
}

/** The people who chose the summary and did not get one today. */
async function findPeople(env: Bindings, now: Date, today: string): Promise<Person[]> {
  const { results } = await env.DB.prepare(
    `SELECT id, email, language, COALESCE(summary_at, 0) AS since FROM users
     WHERE role = 'customer' AND email_weekly = 1 ORDER BY id`,
  ).all<Person>();
  return results.filter(
    ({ since }) =>
      since * 1000 < now.getTime() && todayIn(env.TIME_ZONE, new Date(since * 1000)) !== today,
  );
}

async function readNews(
  db: D1Database,
  { id, showProblems }: Project,
  since: number,
): Promise<News> {
  const [updates, answers, waiting, fixed, payments] = (await db.batch([
    db
      .prepare(
        `SELECT title, body FROM updates WHERE project_id = ? AND published_at > ?
         ORDER BY published_at DESC, rowid DESC`,
      )
      .bind(id, since),
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM comments JOIN updates ON updates.id = comments.update_id
                 WHERE project_id = ?1 AND author_role = 'agency' AND comments.created_at > ?2)
              + (SELECT COUNT(*) FROM problem_messages
                 JOIN problems ON problems.id = problem_messages.problem_id
                 WHERE project_id = ?1 AND author_role = 'agency' AND is_report = 0
                   AND created_at > ?2 AND ?3 = 1) AS count`,
      )
      .bind(id, since, Number(showProblems)),
    db
      .prepare(
        `SELECT title FROM approvals WHERE project_id = ?1 AND approved_on IS NULL
         UNION ALL SELECT title FROM requests WHERE project_id = ?1 AND received_on IS NULL`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM problems
         WHERE project_id = ? AND state = 'fixed' AND state_at > ? AND ? = 1`,
      )
      .bind(id, since, Number(showProblems)),
    db.prepare(`SELECT label FROM payments WHERE project_id = ? AND ${IS_ASKED}`).bind(id),
  ])) as [
    D1Result<{ title: string; body: string }>,
    D1Result<{ count: number }>,
    D1Result<{ title: string }>,
    D1Result<{ count: number }>,
    D1Result<{ label: string }>,
  ];
  return {
    updates: updates.results,
    answers: answers.results[0]?.count ?? 0,
    fixed: fixed.results[0]?.count ?? 0,
    waiting: waiting.results.map(({ title }) => title),
    payments: payments.results.map(({ label }) => label),
  };
}

const list = (items: string[]) => items.map((item) => `- ${item}`).join('\n');

/** One email with all open projects of the person. Null when there is no such project. */
async function writeSummary(env: Bindings, person: Person, origin: string, today: string) {
  const words = wordsFor(person.language);
  const { email: t } = words;
  const projects = (
    await listVisibleProjects(env.DB, { role: 'customer', userId: person.id })
  ).filter(
    ({ archivedOn, finishedOn, startDate }) => !archivedOn && !finishedOn && startDate <= today,
  );
  if (projects.length === 0) return null;
  const [details, ...news] = await Promise.all([
    readCardDetails(env.DB, projects, today, true),
    ...projects.map((project) => readNews(env.DB, project, person.since)),
  ]);
  const parts = projects.map((project, index) => {
    const { updates, answers, fixed, payments, ...others } = news[index] as News;
    const waiting = [...others.waiting, ...payments.map((label) => paymentTitle(label, words))];
    const next = details.get(project.id)?.nextDate;
    // The text of an update is only in an email when the agency chose that.
    const titles = updates.map(({ title, body }) =>
      project.emailText ? `${title}\n${toPlainText(body)}` : title,
    );
    const lines = [
      `${project.name}: ${describePosition(project, today, words)}`,
      updates.length > 0 ? `${t.summaryNew}\n${list(titles)}` : t.summaryQuiet,
      answers > 0 && t.summaryAnswers(answers),
      fixed > 0 && t.summaryFixed(fixed),
      next && t.summaryNext(next.title, formatDate(next.date, words)),
      waiting.length > 0 && `${t.summaryWaiting}\n${list(waiting)}`,
      customerLink(origin, project),
    ];
    return lines.filter(Boolean).join('\n');
  });
  const [settings] = await createPersonalLinks(env, 'settings', [person.id]);
  const warning = projects.some(({ shareToken }) => shareToken) ? `${t.linkWarning}\n\n` : '';
  return {
    to: person.email,
    subject: t.summarySubject(env.AGENCY_NAME),
    text: `${parts.join('\n\n\n')}\n\n\n${warning}${t.choose}\n${origin}/emails/${settings}`,
  };
}

/**
 * Runs every hour. The time is saved after the email, so a failed summary is
 * tried again in the next hour. Without an address of the app there is no
 * customer yet who could have chosen a summary.
 */
export async function sendSummaries(env: Bindings, now = new Date()): Promise<void> {
  const today = todayIn(env.TIME_ZONE, now);
  if (weekdayOf(today) !== WEEKDAY || hourIn(env.TIME_ZONE, now) < FIRST_HOUR) return;
  const origin = await readOrigin(env.DB);
  if (!origin) return;
  const sentAt = Math.min(nowInSeconds(), Math.floor(now.getTime() / 1000));
  const emails = [];
  const people = (await findPeople(env, now, today)).slice(0, MAX_PEOPLE);
  for (const person of people) {
    const email = await writeSummary(env, person, origin, today);
    if (email) emails.push(email);
  }
  if (people.length === 0) return;
  if (emails.length > 0) await sendEmails(env, emails, `summary-${sentAt}`);
  await env.DB.prepare(
    'UPDATE users SET summary_at = ? WHERE id IN (SELECT value FROM json_each(?))',
  )
    .bind(sentAt, JSON.stringify(people.map(({ id }) => id)))
    .run();
}
