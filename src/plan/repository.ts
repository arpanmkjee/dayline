import type { StoredFile } from '../files/repository';
import type { Invoice } from '../invoices/repository';
import { nowInSeconds } from '../lib/time';

export const FEATURE_STATUSES = {
  planned: 'Planned',
  in_progress: 'In progress',
  done: 'Done',
} as const;
export const MILESTONE_KINDS = { commitment: 'Commitment', key_date: 'Key date' } as const;
export const MILESTONE_STATUSES = { planned: 'Planned', done: 'Done', late: 'Late' } as const;
export const LINK_KINDS = { document: 'Document', demo: 'Demo' } as const;

export const PAYMENT_KINDS = { full: 'The full amount', part: 'One part' } as const;
export const PAYMENT_STATUSES = { due: 'Not paid yet', paid: 'Paid' } as const;

export type PaymentStatus = keyof typeof PAYMENT_STATUSES;
export type FeatureStatus = keyof typeof FEATURE_STATUSES;
export type MilestoneStatus = keyof typeof MILESTONE_STATUSES;

export interface Feature {
  id: string;
  title: string;
  status: FeatureStatus;
  /** Null when it is in no phase. */
  phaseId: string | null;
}

export interface Phase {
  id: string;
  title: string;
  /** The day it should be ready, or null. */
  endsOn: string | null;
  /** The numbers from another tool, such as Linear, or null for a phase of your own. */
  source: { done: number; total: number; isStarted: boolean } | null;
  /** The customer does not see it. */
  isHidden: boolean;
}

interface PhaseRow {
  id: string;
  title: string;
  ends_on: string | null;
  source_id: string | null;
  source_done: number;
  source_total: number;
  source_started: number;
  hidden: number;
}

const toPhase = (row: PhaseRow): Phase => ({
  id: row.id,
  title: row.title,
  endsOn: row.ends_on,
  source:
    row.source_id === null
      ? null
      : { done: row.source_done, total: row.source_total, isStarted: row.source_started === 1 },
  isHidden: row.hidden === 1,
});

export type PhaseInput = Pick<Phase, 'title' | 'endsOn'>;

/** What the agency can do with a feature in the list. */
export type FeatureChange = FeatureStatus | 'remove' | { phaseId: string | null };

export interface Milestone {
  id: string;
  title: string;
  kind: keyof typeof MILESTONE_KINDS;
  date: string;
  status: MilestoneStatus;
  /** The date that was agreed first, or null when it never moved. */
  movedFrom: string | null;
  /** The agency marked it as late at some time. 1 is true. */
  wasLate: number;
}

export type MilestoneInput = Pick<Milestone, 'title' | 'kind' | 'date'>;

export interface Link {
  id: string;
  title: string;
  kind: keyof typeof LINK_KINDS;
  url: string;
}

export interface Payment {
  id: string;
  /** A project has at most one payment for the full amount, and any number of parts. */
  kind: keyof typeof PAYMENT_KINDS;
  /** What the payment is for. It can be empty for the full amount. */
  label: string;
  /** Text such as "$1,500", because Dayline never calculates with it. It can be empty. */
  amount: string;
  url: string;
  /** The agency sets it by hand. */
  status: PaymentStatus;
  /** The agency asks for it now, so the customer sees it at the top of the page. 1 is true. */
  asked: number;
  /** Null when the agency added none. */
  invoice: Invoice | null;
}

interface PaymentRow extends Omit<Payment, 'invoice'> {
  hasInvoice: number;
  invoiceNumber: string;
  invoiceUrl: string | null;
}

const toPayment = ({ hasInvoice, invoiceNumber, invoiceUrl, ...payment }: PaymentRow): Payment => ({
  ...payment,
  invoice: hasInvoice ? { number: invoiceNumber, url: invoiceUrl } : null,
});

export type PaymentInput = Omit<Payment, 'id' | 'status' | 'asked' | 'invoice'>;

/** Everything that was agreed for a project: its phases, its scope, its dates, its links, its payments and its files. */
export interface Plan {
  phases: Phase[];
  features: Feature[];
  milestones: Milestone[];
  links: Link[];
  payments: Payment[];
  files: StoredFile[];
}

/** The caller must have checked that the viewer can see the project. */
export async function readPlan(db: D1Database, projectId: string): Promise<Plan> {
  const [phases, features, milestones, links, payments, files] = (await db.batch([
    db
      .prepare(
        `SELECT id, title, ends_on, source_id, source_done, source_total, source_started, hidden
         FROM phases
         WHERE project_id = ? ORDER BY position, rowid`,
      )
      .bind(projectId),
    db
      .prepare(
        'SELECT id, title, status, phase_id AS phaseId FROM features WHERE project_id = ? ORDER BY created_at, rowid',
      )
      .bind(projectId),
    db
      .prepare(
        `SELECT id, title, kind, date, status, moved_from AS movedFrom, was_late AS wasLate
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
        `SELECT p.id, p.kind, p.label, p.amount, p.url, p.status, p.asked,
           i.payment_id IS NOT NULL AS hasInvoice, i.number AS invoiceNumber, i.url AS invoiceUrl
         FROM payments p LEFT JOIN invoices i ON i.payment_id = p.id
         WHERE p.project_id = ? ORDER BY p.created_at, p.rowid`,
      )
      .bind(projectId),
    db
      .prepare('SELECT id, name, size FROM files WHERE project_id = ? ORDER BY created_at, rowid')
      .bind(projectId),
  ])) as [
    D1Result<PhaseRow>,
    D1Result<Feature>,
    D1Result<Milestone>,
    D1Result<Link>,
    D1Result<PaymentRow>,
    D1Result<StoredFile>,
  ];
  return {
    phases: phases.results.map(toPhase),
    features: features.results,
    milestones: milestones.results,
    links: links.results,
    payments: payments.results.map(toPayment),
    files: files.results,
  };
}

/** A phase of another project counts as none. */
const OWN_PHASE = '(SELECT id FROM phases WHERE id = ? AND project_id = ?)';

export const addFeature = (db: D1Database, projectId: string, feature: Omit<Feature, 'id'>) =>
  db
    .prepare(
      `INSERT INTO features (id, project_id, title, status, created_at, phase_id)
       VALUES (?, ?, ?, ?, ?, ${OWN_PHASE})`,
    )
    .bind(
      crypto.randomUUID(),
      projectId,
      feature.title,
      feature.status,
      nowInSeconds(),
      feature.phaseId,
      projectId,
    )
    .run();

/** Changes each feature by its id: its status, or its phase. "remove" takes it off the list. */
export async function changeFeatures(
  db: D1Database,
  projectId: string,
  changes: Map<string, FeatureChange>,
): Promise<void> {
  const statements = [...changes].map(([id, change]) => {
    if (change === 'remove') {
      return db.prepare('DELETE FROM features WHERE id = ? AND project_id = ?').bind(id, projectId);
    }
    return typeof change === 'string'
      ? db
          .prepare('UPDATE features SET status = ? WHERE id = ? AND project_id = ?')
          .bind(change, id, projectId)
      : db
          .prepare(`UPDATE features SET phase_id = ${OWN_PHASE} WHERE id = ? AND project_id = ?`)
          .bind(change.phaseId, projectId, id, projectId);
  });
  if (statements.length > 0) await db.batch(statements);
}

/** A new phase is the last one. */
export const addPhase = (db: D1Database, projectId: string, phase: PhaseInput) =>
  db
    .prepare(
      `INSERT INTO phases (id, project_id, title, ends_on, position)
       SELECT ?1, ?2, ?3, ?4, COALESCE(MAX(position), 0) + 1 FROM phases WHERE project_id = ?2`,
    )
    .bind(crypto.randomUUID(), projectId, phase.title, phase.endsOn)
    .run();

/** Returns false when the project has no such phase. */
export async function savePhase(
  db: D1Database,
  projectId: string,
  id: string,
  phase: PhaseInput,
): Promise<boolean> {
  const saved = await db
    .prepare(
      'UPDATE phases SET title = ?, ends_on = ? WHERE id = ? AND project_id = ? RETURNING id',
    )
    .bind(phase.title, phase.endsOn, id, projectId)
    .first();
  return saved !== null;
}

/** Changes places with the phase before it. The first phase stays where it is. */
export const movePhaseUp = (db: D1Database, projectId: string, id: string) =>
  db
    .prepare(
      `WITH places AS (
         SELECT id, position, LAG(id) OVER list AS before, LAG(position) OVER list AS place
         FROM phases WHERE project_id = ?1 WINDOW list AS (ORDER BY position, rowid)),
       moved AS (SELECT * FROM places WHERE id = ?2 AND before IS NOT NULL)
       UPDATE phases SET position = CASE id
         WHEN ?2 THEN (SELECT place FROM moved) ELSE (SELECT position FROM moved) END
       WHERE id IN (SELECT id FROM moved UNION SELECT before FROM moved)`,
    )
    .bind(projectId, id)
    .run();

export const addMilestone = (db: D1Database, projectId: string, item: MilestoneInput) =>
  db
    .prepare('INSERT INTO milestones (id, project_id, title, kind, date) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), projectId, item.title, item.kind, item.date)
    .run();

/**
 * A date that was late and is now done stays on record as late. "Planned" takes
 * a wrong click back. Returns false when the project has no such date.
 */
export async function setMilestoneStatus(
  db: D1Database,
  projectId: string,
  id: string,
  status: MilestoneStatus,
): Promise<boolean> {
  const changed = await db
    .prepare(
      `UPDATE milestones
       SET status = ?1,
           was_late = CASE ?1 WHEN 'late' THEN 1 WHEN 'planned' THEN 0 ELSE was_late END
       WHERE id = ?2 AND project_id = ?3 RETURNING id`,
    )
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
  table: 'phases' | 'milestones' | 'links' | 'payments',
  projectId: string,
  id: string,
): Promise<boolean> {
  const removed = await db
    .prepare(`DELETE FROM ${table} WHERE id = ? AND project_id = ? RETURNING id`)
    .bind(id, projectId)
    .first();
  return removed !== null;
}

/** Returns false, and adds nothing, when the project already has a payment for the full amount. */
export async function addPayment(
  db: D1Database,
  projectId: string,
  payment: PaymentInput,
): Promise<boolean> {
  const added = await db
    .prepare(
      `INSERT INTO payments (id, project_id, kind, label, amount, url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (project_id) WHERE kind = 'full' DO NOTHING RETURNING id`,
    )
    .bind(
      crypto.randomUUID(),
      projectId,
      payment.kind,
      payment.label,
      payment.amount,
      payment.url,
      nowInSeconds(),
    )
    .first();
  return added !== null;
}

/** Null when the project has no such payment. `isNew` is false when nothing changed. */
export async function setPaymentAsked(
  db: D1Database,
  projectId: string,
  id: string,
  asked: boolean,
): Promise<{ label: string; isNew: boolean } | null> {
  const payment = await db
    .prepare('SELECT label FROM payments WHERE id = ? AND project_id = ?')
    .bind(id, projectId)
    .first<{ label: string }>();
  if (!payment) return null;
  const changed = await db
    .prepare('UPDATE payments SET asked = ?1 WHERE id = ?2 AND asked <> ?1 RETURNING id')
    .bind(Number(asked), id)
    .first();
  return { label: payment.label, isNew: changed !== null };
}

/** Returns false when the project has no such payment. */
export async function setPaymentStatus(
  db: D1Database,
  projectId: string,
  id: string,
  status: PaymentStatus,
): Promise<boolean> {
  const changed = await db
    .prepare('UPDATE payments SET status = ? WHERE id = ? AND project_id = ? RETURNING id')
    .bind(status, id, projectId)
    .first();
  return changed !== null;
}
