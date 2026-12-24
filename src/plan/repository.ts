import type { StoredFile } from '../files/repository';
import { nowInSeconds } from '../lib/time';

export const FEATURE_STATUSES = {
  planned: 'Planned',
  in_progress: 'In progress',
  done: 'Done',
} as const;
export const MILESTONE_KINDS = { commitment: 'Commitment', key_date: 'Key date' } as const;
export const MILESTONE_STATUSES = { planned: 'Planned', done: 'Done', late: 'Late' } as const;
export const LINK_KINDS = { document: 'Document', demo: 'Demo' } as const;

export const PAYMENT_STATUSES = { due: 'Not paid yet', paid: 'Paid' } as const;

export type PaymentStatus = keyof typeof PAYMENT_STATUSES;
export type FeatureStatus = keyof typeof FEATURE_STATUSES;
export type MilestoneStatus = keyof typeof MILESTONE_STATUSES;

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
  status: MilestoneStatus;
  /** The date that was agreed first, or null when it never moved. */
  movedFrom: string | null;
}

export type MilestoneInput = Pick<Milestone, 'title' | 'kind' | 'date'>;

export interface Link {
  id: string;
  title: string;
  kind: keyof typeof LINK_KINDS;
  url: string;
}

export interface Payment {
  /** What the payment is for. It can be empty. */
  label: string;
  url: string;
  /** The agency sets it by hand. */
  status: PaymentStatus;
}

/** Everything that was agreed for a project: its scope, its dates, its links and its files. */
export interface Plan {
  features: Feature[];
  milestones: Milestone[];
  links: Link[];
  payment: Payment | null;
  files: StoredFile[];
}

/** The caller must have checked that the viewer can see the project. */
export async function readPlan(db: D1Database, projectId: string): Promise<Plan> {
  const [features, milestones, links, payment, files] = (await db.batch([
    db
      .prepare(
        'SELECT id, title, status FROM features WHERE project_id = ? ORDER BY created_at, rowid',
      )
      .bind(projectId),
    db
      .prepare(
        `SELECT id, title, kind, date, status, moved_from AS movedFrom
         FROM milestones WHERE project_id = ? ORDER BY date, rowid`,
      )
      .bind(projectId),
    db
      .prepare(
        'SELECT id, title, kind, url FROM links WHERE project_id = ? ORDER BY created_at, rowid',
      )
      .bind(projectId),
    db
      .prepare(
        `SELECT payment_label AS label, payment_url AS url, payment_status AS status
         FROM projects
         WHERE id = ? AND payment_url IS NOT NULL`,
      )
      .bind(projectId),
    db
      .prepare('SELECT id, name, size FROM files WHERE project_id = ? ORDER BY created_at, rowid')
      .bind(projectId),
  ])) as [
    D1Result<Feature>,
    D1Result<Milestone>,
    D1Result<Link>,
    D1Result<Payment>,
    D1Result<StoredFile>,
  ];
  return {
    features: features.results,
    milestones: milestones.results,
    links: links.results,
    payment: payment.results[0] ?? null,
    files: files.results,
  };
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

export const addMilestone = (db: D1Database, projectId: string, item: MilestoneInput) =>
  db
    .prepare('INSERT INTO milestones (id, project_id, title, kind, date) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), projectId, item.title, item.kind, item.date)
    .run();

/** Returns false when the project has no such date. */
export async function setMilestoneStatus(
  db: D1Database,
  projectId: string,
  id: string,
  status: MilestoneStatus,
): Promise<boolean> {
  const changed = await db
    .prepare('UPDATE milestones SET status = ? WHERE id = ? AND project_id = ? RETURNING id')
    .bind(status, id, projectId)
    .first();
  return changed !== null;
}

/**
 * A moved date is planned again. It keeps the date that was agreed first, also
 * when it moves more than once, so the customer always sees the full delay.
 */
export async function moveMilestone(
  db: D1Database,
  projectId: string,
  id: string,
  date: string,
): Promise<boolean> {
  const moved = await db
    .prepare(
      `UPDATE milestones
       SET date = ?1, status = 'planned', moved_from = NULLIF(COALESCE(moved_from, date), ?1)
       WHERE id = ?2 AND project_id = ?3 RETURNING id`,
    )
    .bind(date, id, projectId)
    .first();
  return moved !== null;
}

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

/** Without a payment, the page shows no button. A new link is a new payment, so it is not paid. */
export const setPayment = (
  db: D1Database,
  projectId: string,
  payment: Omit<Payment, 'status'> | null,
) =>
  db
    .prepare(
      `UPDATE projects SET payment_label = ?1, payment_url = ?2,
         payment_status = CASE WHEN payment_url IS ?2 THEN payment_status ELSE 'due' END
       WHERE id = ?3`,
    )
    .bind(payment?.label ?? '', payment?.url ?? null, projectId)
    .run();

/** Returns false when the project has no payment. */
export async function setPaymentStatus(
  db: D1Database,
  projectId: string,
  status: PaymentStatus,
): Promise<boolean> {
  const changed = await db
    .prepare(
      `UPDATE projects SET payment_status = ?
       WHERE id = ? AND payment_url IS NOT NULL RETURNING id`,
    )
    .bind(status, projectId)
    .first();
  return changed !== null;
}
