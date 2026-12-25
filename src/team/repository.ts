import { isOwner } from '../auth/owner';
import type { Bindings } from '../env';
import { nowInSeconds } from '../lib/time';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
}

export interface TeamMemberWithProjects extends TeamMember {
  projects: { id: string; name: string }[];
}

/** Everyone in the team of the agency, without the owner. */
export async function listTeam({ DB, OWNER_EMAIL }: Bindings): Promise<TeamMemberWithProjects[]> {
  const [members, projects] = (await DB.batch([
    DB.prepare(
      `SELECT users.id, name, email FROM team_members
       JOIN users ON users.id = team_members.user_id
       WHERE email <> ? ORDER BY name, users.id`,
    ).bind(OWNER_EMAIL.trim()),
    DB.prepare(
      `SELECT projects.id, name, user_id FROM project_team
       JOIN projects ON projects.id = project_team.project_id
       WHERE archived_on IS NULL ORDER BY start_date DESC, name`,
    ),
  ])) as [D1Result<TeamMember>, D1Result<{ id: string; name: string; user_id: string }>];
  const byMember = Map.groupBy(projects.results, ({ user_id }) => user_id);
  return members.results.map((member) => ({
    ...member,
    projects: (byMember.get(member.id) ?? []).map(({ id, name }) => ({ id, name })),
  }));
}

/** The team members on one project, without the owner. */
export const listProjectTeam = async ({ DB, OWNER_EMAIL }: Bindings, projectId: string) =>
  (
    await DB.prepare(
      `SELECT users.id, name, email FROM project_team
       JOIN users ON users.id = project_team.user_id
       WHERE project_id = ? AND email <> ? ORDER BY name, users.id`,
    )
      .bind(projectId, OWNER_EMAIL.trim())
      .all<TeamMember>()
  ).results;

/** The owner and the team members on one project. The owner has no id before the first sign-in. */
export async function listProjectAgency(
  env: Bindings,
  projectId: string,
): Promise<{ id: string | null; email: string }[]> {
  const email = env.OWNER_EMAIL.trim();
  const [id, team] = await Promise.all([
    env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'),
    listProjectTeam(env, projectId),
  ]);
  return [{ id, email }, ...team];
}

export type AddResult = 'added' | 'already a member' | 'owner' | 'customer';

/** A customer cannot join the team, because one address has one kind of access. */
export async function addTeamMember(
  env: Bindings,
  { name, email }: Omit<TeamMember, 'id'>,
): Promise<AddResult> {
  if (isOwner(env, email)) return 'owner';
  const known = await env.DB.prepare('SELECT role FROM users WHERE email = ?')
    .bind(email)
    .first<string>('role');
  if (known === 'customer') return 'customer';
  const now = nowInSeconds();
  const [, joined] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO users (id, role, name, email, created_at) VALUES (?, 'agency', ?, ?, ?)
       ON CONFLICT (email) DO NOTHING`,
    ).bind(crypto.randomUUID(), name, email, now),
    env.DB.prepare(
      `INSERT INTO team_members (user_id, created_at)
       SELECT id, ? FROM users WHERE email = ? AND role = 'agency' ON CONFLICT DO NOTHING`,
    ).bind(now, email),
  ]);
  return joined?.meta.changes ? 'added' : 'already a member';
}

export const findTeamMember = (db: D1Database, id: string) =>
  db
    .prepare(
      `SELECT users.id, name, email FROM team_members
       JOIN users ON users.id = team_members.user_id WHERE users.id = ?`,
    )
    .bind(id)
    .first<TeamMember>();

/** Their sessions and projects go with them. What they wrote stays, with their name. */
export async function removeTeamMember(env: Bindings, id: string): Promise<boolean> {
  const member = await findTeamMember(env.DB, id);
  if (!member) return false;
  const table = isOwner(env, member.email) ? 'team_members WHERE user_id' : 'users WHERE id';
  await env.DB.prepare(`DELETE FROM ${table} = ?`).bind(id).run();
  return true;
}

/** Makes exactly these people the team of the project. Other ids are ignored. */
export const setProjectTeam = (db: D1Database, projectId: string, ids: string[]) =>
  db.batch([
    db.prepare('DELETE FROM project_team WHERE project_id = ?').bind(projectId),
    db
      .prepare(
        `INSERT INTO project_team (project_id, user_id)
         SELECT ?, user_id FROM team_members WHERE user_id IN (SELECT value FROM json_each(?))`,
      )
      .bind(projectId, JSON.stringify(ids)),
  ]);
