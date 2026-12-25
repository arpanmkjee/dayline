import type { Child } from 'hono/jsx';
import { FileRow, UploadForm } from '../files/views';
import { en, useWords, type Words } from '../i18n';
import { InvoiceButton, InvoiceForm } from '../invoices/views';
import { dayOfDate, formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import { Field } from '../ui/field';
import { MAX_AMOUNT } from './form';
import { isOffered } from './payments';
import {
  LINK_KINDS,
  MILESTONE_KINDS,
  type Milestone,
  type MilestoneStatus,
  PAYMENT_KINDS,
  type Payment as PaymentItem,
  type Plan,
} from './repository';

export interface PlanProps {
  projectPath: string;
  plan: Plan;
  today: string;
  isAgency: boolean;
  failed?: FailedForm;
}

/** For the agency, in a part without data. */
export const UNSEEN = 'Your customer does not see this part yet.';

export const Options = ({ of, selected }: { of: Record<string, string>; selected?: string }) => (
  <>
    {Object.entries(of).map(([value, label]) => (
      <option value={value} selected={value === selected}>
        {label}
      </option>
    ))}
  </>
);

interface AddFormProps {
  action: string;
  label: string;
  open: boolean;
  children: Child;
}

export const AddForm = ({ action, label, open, children }: AddFormProps) => (
  <details open={open}>
    <summary>{label}</summary>
    <form method="post" action={action} class="stack">
      {children}
      <button type="submit" class="button button-light">
        {label}
      </button>
    </form>
  </details>
);

interface RemoveProps {
  action: string;
  title: string;
  /** The words to click, when "Remove" alone could mean two things. */
  label?: string;
}

export const RemoveForm = ({ action, title, label = 'Remove' }: RemoveProps) => (
  <details>
    <summary aria-label={`Remove ${title}`}>{label}</summary>
    <form method="post" action={action}>
      <button type="submit" class="button button-danger">
        Yes, remove {title}
      </button>
    </form>
  </details>
);

/** A date in the past is never "done" on its own: only the agency can say that. */
export function describeMilestone(
  {
    date,
    status,
    movedFrom,
    wasLate,
  }: Pick<Milestone, 'date' | 'status'> & Partial<Pick<Milestone, 'movedFrom' | 'wasLate'>>,
  today: string,
  t: Words = en,
): string {
  if (status === 'done' && wasLate && !movedFrom) return t.plan.doneLate;
  if (status !== 'planned') return t.plan.dateStatus[status];
  const days = dayOfDate(today, date) - 1;
  if (days < 0) return t.plan.passed;
  if (days === 0) return t.days.today;
  return new Intl.RelativeTimeFormat(t.locale).format(days, 'day');
}

interface MilestoneToolsProps {
  path: string;
  milestone: Milestone;
  failed?: FailedForm;
}

const MilestoneTools = ({ path, milestone, failed }: MilestoneToolsProps) => {
  const { title, status, date } = milestone;
  const button = (value: MilestoneStatus, label: string) =>
    value !== status && (
      <button type="submit" name="status" value={value} class="button button-light">
        {label}
      </button>
    );
  return (
    <div class="row-tools">
      <details open={failed !== undefined}>
        <summary aria-label={`Change ${title}`}>Change</summary>
        <form method="post" action={`${path}/status`} class="actions">
          {button('done', 'Mark as done')}
          {button('late', 'Mark as late')}
          {button('planned', 'Mark as planned')}
        </form>
        <form method="post" action={`${path}/move`} class="stack-small">
          <Field
            label="New date"
            name="date"
            type="date"
            value={failed?.values.date ?? date}
            error={failed?.errors.date}
            required
          />
          <button type="submit" class="button button-light">
            Move the date
          </button>
        </form>
      </details>
      <RemoveForm action={`${path}/remove`} title={title} />
    </div>
  );
};

export const KeyDates = ({ projectPath, plan, today, isAgency, failed }: PlanProps) => {
  const t = useWords();
  const own = failed?.form === 'milestone' ? failed : undefined;
  if (plan.milestones.length === 0 && !isAgency) return null;
  return (
    <section class="card card-tint" aria-labelledby="dates">
      <h2 id="dates">{t.plan.dates}</h2>
      {plan.milestones.length === 0 && <p class="empty">There are no dates yet. {UNSEEN}</p>}
      <ul class="rows">
        {plan.milestones.map((milestone) => (
          <li>
            <div class="row">
              <span>
                <bdi>{milestone.title}</bdi>
                {isAgency && <small>{MILESTONE_KINDS[milestone.kind]}</small>}
                {milestone.movedFrom && (
                  <small>{t.plan.movedFrom(formatDate(milestone.movedFrom, t, today))}</small>
                )}
              </span>
              <strong class="row-end">
                {formatDate(milestone.date, t, today)}
                <small class={`date-${milestone.status}`}>
                  {describeMilestone(milestone, today, t)}
                </small>
              </strong>
            </div>
            {isAgency && (
              <MilestoneTools
                path={`${projectPath}/dates/${milestone.id}`}
                milestone={milestone}
                failed={failed?.form === `move-${milestone.id}` ? failed : undefined}
              />
            )}
          </li>
        ))}
      </ul>
      {isAgency && (
        <AddForm action={`${projectPath}/dates`} label="Add a date" open={own !== undefined}>
          <Field
            label="Name of the date"
            name="title"
            value={own?.values.title}
            error={own?.errors.title}
            maxlength={90}
            required
          />
          <Field
            label="Date"
            name="date"
            type="date"
            value={own?.values.date}
            error={own?.errors.date}
            required
          />
          <Field label="Kind" name="kind" error={own?.errors.kind}>
            <Options of={MILESTONE_KINDS} selected={own?.values.kind} />
          </Field>
        </AddForm>
      )}
    </section>
  );
};

const OutsideLink = ({ title, url }: { title: string; url: string }) => (
  <a href={url} class="row outside-link" rel="noreferrer">
    <bdi>{title}</bdi>
    <span aria-hidden="true">↗</span>
  </a>
);

const linksOf = ({ links }: Plan, kind: keyof typeof LINK_KINDS) =>
  links.filter((link) => link.kind === kind);

/** For the customer, next to the updates: they try the work after they read about it. */
export const Demos = ({ plan }: Pick<PlanProps, 'plan'>) => {
  const t = useWords().plan;
  const demos = linksOf(plan, 'demo');
  if (demos.length === 0) return null;
  return (
    <section class="card" aria-label={t.demos}>
      <h2>{t.demos}</h2>
      <ul class="rows">
        {demos.map((link) => (
          <li>
            <OutsideLink {...link} />
          </li>
        ))}
      </ul>
    </section>
  );
};

/** For the customer. A visitor with the public link has `ClosedParts` instead. */
export const Documents = ({ projectPath, plan }: Pick<PlanProps, 'projectPath' | 'plan'>) => {
  const t = useWords().plan;
  const links = linksOf(plan, 'document');
  if (links.length + plan.files.length === 0) return null;
  return (
    <section class="card" aria-label={t.documents}>
      <h2>{t.documents}</h2>
      <ul class="rows">
        {links.map((link) => (
          <li>
            <OutsideLink {...link} />
          </li>
        ))}
        {plan.files.map((file) => (
          <li>
            <FileRow projectPath={projectPath} file={file} />
          </li>
        ))}
      </ul>
    </section>
  );
};

/** For the agency, which adds both kinds in one place. */
export const Links = (props: PlanProps) => {
  const t = useWords();
  const { projectPath, plan, failed } = props;
  const own = failed?.form === 'link' ? failed : undefined;
  const group = (kind: keyof typeof LINK_KINDS, heading: string, empty: string) => {
    const links = linksOf(plan, kind);
    const files = kind === 'document' ? plan.files : [];
    return (
      <>
        <h2>{heading}</h2>
        {links.length + files.length === 0 && (
          <p class="empty">
            {empty} {UNSEEN}
          </p>
        )}
        <ul class="rows">
          {links.map(({ id, title, url }) => (
            <li>
              <OutsideLink title={title} url={url} />
              <RemoveForm action={`${projectPath}/links/${id}/remove`} title={title} />
            </li>
          ))}
          {files.map((file) => (
            <li>
              <FileRow projectPath={projectPath} file={file} />
              <RemoveForm action={`${projectPath}/files/${file.id}/remove`} title={file.name} />
            </li>
          ))}
        </ul>
      </>
    );
  };
  return (
    <section class="card" aria-label={t.plan.links}>
      {group('demo', t.plan.demos, 'There are no demos yet.')}
      {group('document', t.plan.documents, 'There are no documents yet.')}
      <UploadForm projectPath={projectPath} />
      <AddForm action={`${projectPath}/links`} label="Add a link" open={own !== undefined}>
        <Field label="Kind" name="kind" error={own?.errors.kind}>
          <Options of={LINK_KINDS} selected={own?.values.kind} />
        </Field>
        <Field
          label="Name of the link"
          name="title"
          value={own?.values.title}
          error={own?.errors.title}
          maxlength={90}
          required
        />
        <Field
          label="Link, starting with https://"
          name="url"
          type="url"
          value={own?.values.url}
          error={own?.errors.url}
          required
        />
      </AddForm>
    </section>
  );
};

interface ClosedPartsProps {
  projectPath: string;
  plan: Plan;
  hasPayment: boolean;
}

/** For a visitor with the public link: only the names of the documents, and that there is a payment. */
export const ClosedParts = ({ projectPath, plan, hasPayment }: ClosedPartsProps) => {
  const documents = [
    ...plan.links.filter(({ kind }) => kind === 'document').map(({ title }) => title),
    ...plan.files.map(({ name }) => name),
  ];
  const t = useWords().plan;
  if (documents.length === 0 && !hasPayment) return null;
  const heading = !hasPayment
    ? t.documents
    : documents.length > 0
      ? t.paymentAndDocuments
      : t.payment;
  return (
    <section class="card card-tint stack" aria-labelledby="closed">
      <h2 id="closed">{heading}</h2>
      {documents.length > 0 && (
        <ul class="plain-list">
          {documents.map((name) => (
            <li dir="auto">{name}</li>
          ))}
        </ul>
      )}
      <p>{t.closed}</p>
      <a href={projectPath} class="button">
        {t.openWithEmail}
      </a>
    </section>
  );
};

interface PayButtonProps {
  projectPath: string;
  payment: PaymentItem;
  /** The other payments get a light button. */
  isNext?: boolean;
  /** False for a payment that is paid, which can still have an invoice. */
  canPay?: boolean;
}

/** The payment page and the invoice, in the payments and in "What do you need from me?". */
export const PayButton = ({
  projectPath,
  payment,
  isNext = true,
  canPay = true,
}: PayButtonProps) => {
  const t = useWords();
  const label = payment.label || t.plan.paymentFor;
  return (
    <div class="actions">
      {canPay && (
        <a href={payment.url} class={isNext ? 'button' : 'button button-light'} rel="noreferrer">
          {t.plan.pay}
          <span class="visually-hidden"> {label}</span>
        </a>
      )}
      {payment.invoice && (
        <InvoiceButton
          path={`${projectPath}/payments/${payment.id}`}
          invoice={payment.invoice}
          label={label}
        />
      )}
    </div>
  );
};

const PaymentRow = ({ projectPath, payment, isNext, canPay }: PayButtonProps) => {
  const t = useWords();
  return (
    <>
      <div class="row">
        <span>
          <bdi>{payment.label || t.plan.paymentFor}</bdi>
          {payment.amount && (
            <small>
              <bdi>{payment.amount}</bdi>
            </small>
          )}
        </span>
        <span class={`pill payment-${payment.status}`}>{t.plan.paymentStatus[payment.status]}</span>
      </div>
      {(canPay || payment.invoice) && (
        <PayButton projectPath={projectPath} payment={payment} isNext={isNext} canPay={canPay} />
      )}
      {canPay && <p class="small">{t.plan.payAt(new URL(payment.url).host)}</p>}
    </>
  );
};

/**
 * One button for the full amount, one for each part, or both, so that the
 * customer can choose. After the first payment, the choice is made: the page
 * offers only what is still open.
 */
export const Payment = ({ projectPath, plan, isAgency, failed }: PlanProps) => {
  const t = useWords();
  const { payments } = plan;
  if (payments.length === 0 && !isAgency) return null;
  const own = failed?.form === 'payment' ? failed : undefined;
  const parts = payments.filter(({ kind }) => kind === 'part');
  const full = payments.find(({ kind }) => kind === 'full');
  const paidParts = parts.filter(({ status }) => status === 'paid').length;
  const isPaidInFull = full?.status === 'paid';
  const canPay = (payment: PaymentItem) => isOffered(payment, payments);
  const shown = [...parts, ...(full ? [full] : [])].filter(
    (payment) => isAgency || payment.status === 'paid' || canPay(payment),
  );
  // A dark button only for what the agency asks for. The customer can still pay the others early.
  const next = shown.find((payment) => payment.asked === 1 && canPay(payment));
  return (
    <section class="card card-tint stack" aria-labelledby="payment">
      <h2 id="payment">{t.plan.payment}</h2>
      {payments.length === 0 && <p class="empty">There are no payments yet. {UNSEEN}</p>}
      {parts.length > 1 && !isPaidInFull && <p>{t.plan.partsPaid(paidParts, parts.length)}</p>}
      {shown.length > 0 && (
        <ul class="rows">
          {shown.map((payment) => {
            const path = `${projectPath}/payments/${payment.id}`;
            const title = payment.label || 'this payment';
            return (
              <li class="stack-small">
                {payment === full && canPay(payment) && parts.length > 0 && (
                  <strong>{t.plan.payAll}</strong>
                )}
                <PaymentRow
                  projectPath={projectPath}
                  payment={payment}
                  isNext={payment === next}
                  canPay={canPay(payment)}
                />
                {isAgency && payment.status === 'due' && !canPay(payment) && (
                  <p class="small">
                    {payment === full
                      ? 'Your customer does not see this, because a part is paid.'
                      : 'Your customer does not see this, because the full amount is paid.'}
                  </p>
                )}
                {isAgency && canPay(payment) && (
                  <form method="post" action={`${path}/asked`} class="stack-small">
                    {payment.asked === 1 && (
                      <p class="small">Your customer sees this at the top of the page.</p>
                    )}
                    <div>
                      <button
                        type="submit"
                        name="asked"
                        value={payment.asked === 1 ? 'no' : 'yes'}
                        class="button button-light"
                      >
                        {payment.asked === 1 ? 'Stop asking' : 'Ask for this payment'}
                        <span class="visually-hidden">: {title}</span>
                      </button>
                    </div>
                  </form>
                )}
                {isAgency && (
                  <>
                    <form method="post" action={`${path}/status`}>
                      <button
                        type="submit"
                        name="status"
                        value={payment.status === 'due' ? 'paid' : 'due'}
                        class="button button-light"
                      >
                        {payment.status === 'due' ? 'Mark as paid' : 'Mark as not paid'}
                        <span class="visually-hidden"> {title}</span>
                      </button>
                    </form>
                    <InvoiceForm
                      path={path}
                      invoice={payment.invoice}
                      title={title}
                      failed={failed?.form === `invoice-${payment.id}` ? failed : undefined}
                    />
                    {payment.invoice && (
                      <RemoveForm
                        action={`${path}/invoice/remove`}
                        title={`the invoice for ${title}`}
                        label="Remove the invoice"
                      />
                    )}
                    <RemoveForm action={`${path}/remove`} title={title} />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {isAgency && (
        <AddForm action={`${projectPath}/payments`} label="Add a payment" open={own !== undefined}>
          <p class="small">
            Add the full amount, the parts, or both. With both, your customer can choose.
          </p>
          <Field label="This link pays" name="kind" error={own?.errors.kind}>
            <Options of={PAYMENT_KINDS} selected={own?.values.kind ?? (full ? 'part' : 'full')} />
          </Field>
          <Field
            label="What is this payment for?"
            name="label"
            value={own?.values.label}
            error={own?.errors.label}
            maxlength={90}
          />
          <Field
            label="Amount, such as $1,500 (you can leave this empty)"
            name="amount"
            value={own?.values.amount}
            error={own?.errors.amount}
            maxlength={MAX_AMOUNT}
          />
          <Field
            label="Payment link"
            name="url"
            type="url"
            value={own?.values.url}
            error={own?.errors.url}
            required
          />
        </AddForm>
      )}
    </section>
  );
};
