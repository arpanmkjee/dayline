import { nowInSeconds } from '../lib/time';

export const FEATURE_STATUSES = {
  planned: 'Planned',
  in_progress: 'In progress',
  done: 'Done',
} as const;
export const MILESTONE_KINDS = { commitment: 'Commitment', key_date: 'Key date' } as const;
export const LINK_KINDS = { document: 'Document', demo: 'Demo' } as const;

export type FeatureStatus = keyof typeof FEATURE_STATUSES;

export interface Feature {
  id: string;
  title: string;
  status: FeatureStatus;
}

export interface Milestone {
  id: string;
  title: string;
  kind: keyof typeof MILESTONE_KINDS;
  date: string;
}

export interface Link {
  id: string;
  title: string;
  kind: keyof typeof LINK_KINDS;
  url: string;
}

/** Everything that was agreed for a project: its scope, its dates and its links. */
export interface Plan {
  features: Feature[];
  milestones: Milestone[];
  links: Link[];
}

/** The caller must have checked that the viewer can see the project. */
export async function readPlan(db: D1Database, projectId: string): Promise<Plan> {
  const [features, milestones, links] = (await db.batch([
    db
      .prepare(
        'SELECT id, title, status FROM features WHERE project_id = ? ORDER BY created_at, rowid',
      )
      .bind(projectId),
    db
      .prepare(
        'SELECT id, title, kind, date FROM milestones WHERE project_id = ? ORDER BY date, rowid',
      )
      .bind(projectId),
    db
      .prepare(
        'SELECT id, title, kind, url FROM links WHERE project_id = ? ORDER BY created_at, rowid',
      )
      .bind(projectId),
  ])) as [D1Result<Feature>, D1Result<Milestone>, D1Result<Link>];
  return { features: features.results, milestones: milestones.results, links: links.results };
}

export const addFeature = (db: D1Database, projectId: string, feature: Omit<Feature, 'id'>) =>
  db
    .prepare(
      'INSERT INTO features (id, project_id, title, status, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(crypto.randomUUID(), projectId, feature.title, feature.status, nowInSeconds())
    .run();

/** Sets the status of each feature by its id. "remove" takes it off the list. */
export async function changeFeatures(
  db: D1Database,
  projectId: string,
  changes: Map<string, FeatureStatus | 'remove'>,
): Promise<void> {
  const statements = [...changes].map(([id, change]) =>
    change === 'remove'
      ? db.prepare('DELETE FROM features WHERE id = ? AND project_id = ?').bind(id, projectId)
      : db
          .prepare('UPDATE features SET status = ? WHERE id = ? AND project_id = ?')
          .bind(change, id, projectId),
  );
  if (statements.length > 0) await db.batch(statements);
}

export const addMilestone = (db: D1Database, projectId: string, item: Omit<Milestone, 'id'>) =>
  db
    .prepare('INSERT INTO milestones (id, project_id, title, kind, date) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), projectId, item.title, item.kind, item.date)
    .run();

export const addLink = (db: D1Database, projectId: string, link: Omit<Link, 'id'>) =>
  db
    .prepare(
      'INSERT INTO links (id, project_id, kind, title, url, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(crypto.randomUUID(), projectId, link.kind, link.title, link.url, nowInSeconds())
    .run();

/** Returns false when the project has no such item. */
export async function removeFrom(
  db: D1Database,
  table: 'milestones' | 'links',
  projectId: string,
  id: string,
): Promise<boolean> {
  const removed = await db
    .prepare(`DELETE FROM ${table} WHERE id = ? AND project_id = ? RETURNING id`)
    .bind(id, projectId)
    .first();
  return removed !== null;
}
