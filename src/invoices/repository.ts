import type { Bindings } from '../env';
import { nowInSeconds } from '../lib/time';

export interface Invoice {
  /** As the agency typed it. It can be empty. */
  number: string;
  /** Null for a PDF, which has an address inside the app. */
  url: string | null;
}

export type InvoiceLink = Invoice & { url: string };

interface StoredInvoice {
  fileId: string;
  fileName: string;
}

const OWN_PAYMENT = 'SELECT id FROM payments WHERE id = ? AND project_id = ?';

/**
 * A payment has one invoice, so a new one replaces the earlier one. The caller
 * must empty the trash. Returns false when the project has no such payment.
 */
async function saveInvoice(
  db: D1Database,
  projectId: string,
  paymentId: string,
  { number, url, file }: Invoice & { file?: StoredInvoice },
): Promise<boolean> {
  // A real DELETE, because only that starts the trigger that fills the trash.
  const [, saved] = await db.batch([
    db
      .prepare(`DELETE FROM invoices WHERE payment_id = (${OWN_PAYMENT})`)
      .bind(paymentId, projectId),
    db
      .prepare(
        `INSERT INTO invoices (payment_id, number, url, file_id, file_name, created_at)
         SELECT id, ?, ?, ?, ?, ? FROM (${OWN_PAYMENT}) RETURNING payment_id`,
      )
      .bind(
        number,
        url,
        file?.fileId ?? null,
        file?.fileName ?? null,
        nowInSeconds(),
        paymentId,
        projectId,
      ),
  ]);
  return (saved?.results.length ?? 0) > 0;
}

export const saveInvoiceLink = (
  db: D1Database,
  projectId: string,
  paymentId: string,
  invoice: InvoiceLink,
) => saveInvoice(db, projectId, paymentId, invoice);

/** Stores the contents first, so every invoice on the page can be opened. */
export async function saveInvoiceFile(
  env: Bindings,
  projectId: string,
  paymentId: string,
  { number, fileName }: { number: string; fileName: string },
  contents: ReadableStream,
): Promise<boolean> {
  const fileId = crypto.randomUUID();
  await env.FILES.put(fileId, contents);
  let isSaved = false;
  try {
    const file = { fileId, fileName };
    isSaved = await saveInvoice(env.DB, projectId, paymentId, { number, url: null, file });
  } finally {
    if (!isSaved) await env.FILES.delete(fileId);
  }
  return isSaved;
}

/** Finds the PDF of a payment. An invoice that is a link has none. */
export const findInvoiceFile = (db: D1Database, projectId: string, paymentId: string) =>
  db
    .prepare(
      `SELECT file_id AS fileId, file_name AS fileName FROM invoices
       WHERE payment_id = (${OWN_PAYMENT}) AND file_id IS NOT NULL`,
    )
    .bind(paymentId, projectId)
    .first<StoredInvoice>();

/** Returns false when the payment has no invoice. The caller must empty the trash. */
export async function removeInvoice(
  db: D1Database,
  projectId: string,
  paymentId: string,
): Promise<boolean> {
  const removed = await db
    .prepare(`DELETE FROM invoices WHERE payment_id = (${OWN_PAYMENT}) RETURNING payment_id`)
    .bind(paymentId, projectId)
    .first();
  return removed !== null;
}
