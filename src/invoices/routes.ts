import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { disposition, isPdf, readFileName } from '../files/rules';
import { emptyTrash } from '../files/trash';
import { readFields } from '../lib/form';
import { ID, idParam } from '../lib/id';
import { withProject } from '../projects/middleware';
import { showProject } from '../projects/page';
import type { NoticeKey } from '../ui/notices';
import { MAX_INVOICE_SIZE, MAX_NUMBER, parseInvoiceLink, readNumber } from './form';
import { findInvoiceFile, removeInvoice, saveInvoiceFile, saveInvoiceLink } from './repository';

const INVOICE = `/projects/${ID}/payments/${idParam('paymentId')}/invoice` as const;

const pageWith = (c: Context<AppEnv>, notice: NoticeKey) =>
  `/projects/${c.var.project.id}?notice=${notice}`;

/** The PDF, for the customer and the owner. */
export const invoiceRoutes = new Hono<AppEnv>();

invoiceRoutes.get(INVOICE, withProject, async (c) => {
  const { viewer, project } = c.var;
  // The team does not see payments, so it does not see invoices.
  if (viewer.role === 'agency' && !viewer.isOwner) return c.notFound();
  const file = await findInvoiceFile(c.env.DB, project.id, c.req.param('paymentId'));
  const contents = file && (await c.env.FILES.get(file.fileId, 'stream'));
  if (!contents) return c.notFound();
  // The type is fixed, so a page that is named ".pdf" still cannot run here.
  return c.body(contents, 200, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': disposition('inline', file.fileName),
  });
});

/** Changes to invoices, for the owner only. */
export const invoiceAdminRoutes = new Hono<AppEnv>();

invoiceAdminRoutes.post(INVOICE, withProject, async (c) => {
  const paymentId = c.req.param('paymentId');
  const values = await readFields(c, ['number', 'url']);
  const parsed = parseInvoiceLink(values);
  if (!parsed.ok) {
    return showProject(c, { form: `invoice-${paymentId}`, values, errors: parsed.errors });
  }
  const saved = await saveInvoiceLink(c.env.DB, c.var.project.id, paymentId, parsed.value);
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return saved ? c.redirect(pageWith(c, 'invoice-added'), 303) : c.notFound();
});

/** Takes the PDF itself as the body, for the same reasons as the other files. */
invoiceAdminRoutes.post(`${INVOICE}/file`, withProject, async (c) => {
  const fileName = readFileName(c.req.header('X-File-Name'));
  if (!fileName || !isPdf({ name: fileName })) return c.text('Choose a PDF file.', 422);
  const number = readNumber(c.req.header('X-Invoice-Number'));
  if (number === null) {
    return c.text(`Use ${MAX_NUMBER} characters or fewer for the number.`, 422);
  }
  const size = Number(c.req.header('Content-Length'));
  const contents = c.req.raw.body;
  if (!contents || !(size > 0)) return c.text('This file is empty.', 422);
  if (size > MAX_INVOICE_SIZE) return c.text('This file is too large. The limit is 5 MB.', 413);
  const invoice = { number, fileName };
  let saved: boolean;
  try {
    const paymentId = c.req.param('paymentId');
    saved = await saveInvoiceFile(c.env, c.var.project.id, paymentId, invoice, contents);
  } catch (cause) {
    console.error('An invoice was not stored.', cause);
    return c.text('The invoice was not stored. The free file storage may be full.', 503);
  }
  if (!saved) return c.text('This payment is not on the page any more.', 404);
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return c.body(null, 201, { Location: pageWith(c, 'invoice-added') });
});

invoiceAdminRoutes.post(`${INVOICE}/remove`, withProject, async (c) => {
  const removed = await removeInvoice(c.env.DB, c.var.project.id, c.req.param('paymentId'));
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return removed ? c.redirect(pageWith(c, 'invoice-removed'), 303) : c.notFound();
});
