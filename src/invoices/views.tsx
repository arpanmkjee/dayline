import { useWords } from '../i18n';
import type { FailedForm } from '../projects/failed-form';
import { Field } from '../ui/field';
import { MAX_INVOICE_SIZE, MAX_NUMBER } from './form';
import type { Invoice } from './repository';

interface LinkProps {
  /** The address of the payment. */
  path: string;
  invoice: Invoice;
  /** What the payment is for, because a page can have more than one invoice. */
  label: string;
}

/** Opens the invoice in a new tab, where the browser shows a PDF by itself, also on a phone. */
export const InvoiceButton = ({ path, invoice, label }: LinkProps) => {
  const t = useWords();
  return (
    <a
      href={invoice.url ?? `${path}/invoice`}
      class="button button-light"
      target="_blank"
      rel="noopener noreferrer"
    >
      {/* One element, because a button drops the spaces between its parts. */}
      <span>
        {t.plan.invoice} {invoice.number && <bdi>{invoice.number}</bdi>}
        <span class="visually-hidden">
          {' '}
          {label} {t.plan.newTab}
        </span>
      </span>
    </a>
  );
};

interface FormProps {
  path: string;
  invoice: Invoice | null;
  title: string;
  failed?: FailedForm;
}

/** A link goes as a plain form. The script sends a PDF, as for the other files. */
export const InvoiceForm = ({ path, invoice, title, failed }: FormProps) => {
  const label = invoice ? 'Replace the invoice' : 'Add the invoice';
  const messageId = `invoice-message-${path.split('/').at(-1)}`;
  return (
    <details open={failed !== undefined}>
      <summary aria-label={`${label} for ${title}`}>{label}</summary>
      <form
        method="post"
        action={`${path}/invoice`}
        class="stack"
        data-upload={`${path}/invoice/file`}
        data-max-size={MAX_INVOICE_SIZE}
      >
        <Field
          label="Invoice number (you can leave this empty)"
          name="number"
          value={failed?.values.number}
          error={failed?.errors.number}
          maxlength={MAX_NUMBER}
        />
        <div class="field">
          <label>
            <span>PDF, up to 5 MB</span>
            <input
              type="file"
              name="file"
              class="input"
              accept=".pdf,application/pdf"
              aria-describedby={messageId}
            />
          </label>
          <p id={messageId} class="error" role="alert" />
        </div>
        <Field
          label="Or a link to the invoice"
          name="url"
          type="url"
          value={failed?.values.url}
          error={failed?.errors.url}
        />
        <button type="submit" class="button button-light">
          Save invoice
        </button>
        <noscript>Turn on JavaScript to upload a PDF.</noscript>
      </form>
      <script type="module" src="/upload.js" />
    </details>
  );
};
