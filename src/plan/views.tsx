import type { Child } from 'hono/jsx';
import { FileRow, UploadForm } from '../files/views';
import { en, useWords, type Words } from '../i18n';
import { dayOfDate, formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import { Field } from '../ui/field';
import {
  FEATURE_STATUSES,
  LINK_KINDS,
  MILESTONE_KINDS,
  type Milestone,
  type MilestoneStatus,
  type Plan,
} from './repository';

interface PlanProps {
  projectPath: string;
  plan: Plan;
  today: string;
  isAgency: boolean;
  failed?: FailedForm;
}

const Options = ({ of, selected }: { of: Record<string, string>; selected?: string }) => (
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

export const RemoveForm = ({ action, title }: { action: string; title: string }) => (
  <details>
    <summary aria-label={`Remove ${title}`}>Remove</summary>
    <form method="post" action={action}>
      <button type="submit" class="button button-danger">
        Yes, remove {title}
      </button>
    </form>
  </details>
);

/** A date in the past is never "done" on its own: only the agency can say that. */
export function describeMilestone(
  { date, status }: Milestone,
  today: string,
  t: Words = en,
): string {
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
  return (
    <section class="card card-tint" aria-labelledby="dates">
      <h2 id="dates">{t.plan.dates}</h2>
      {plan.milestones.length === 0 && <p class="empty">{t.plan.noDates}</p>}
      <ul class="rows">
        {plan.milestones.map((milestone) => (
          <li>
            <div class="row">
              <span>
                <bdi>{milestone.title}</bdi>
                <small>{t.plan.kinds[milestone.kind]}</small>
                {milestone.movedFrom && (
                  <small>{t.plan.movedFrom(formatDate(milestone.movedFrom, t))}</small>
                )}
              </span>
              <strong class="row-end">
                {formatDate(milestone.date, t)}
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

export const Features = ({ projectPath, plan, isAgency, failed }: PlanProps) => {
  const t = useWords();
  const own = failed?.form === 'feature' ? failed : undefined;
  const list = (
    <ul class="rows">
      {plan.features.map(({ id, title, status }) => (
        <li class="row">
          <bdi>{title}</bdi>
          {isAgency ? (
            <select
              name={`status-${id}`}
              aria-label={`Status of ${title}`}
              class={`status status-${status}`}
            >
              <Options of={FEATURE_STATUSES} selected={status} />
              <option value="remove">Remove</option>
            </select>
          ) : (
            <span class={`pill status-${status}`}>{t.plan.featureStatus[status]}</span>
          )}
        </li>
      ))}
    </ul>
  );
  return (
    <section class="card" aria-labelledby="features">
      <h2 id="features">{isAgency ? 'Features' : t.plan.features}</h2>
      {plan.features.length === 0 && <p class="empty">{t.plan.noFeatures}</p>}
      {isAgency && plan.features.length > 0 ? (
        <form method="post" action={`${projectPath}/features/status`} class="stack">
          {list}
          <button type="submit" class="button button-light">
            Save features
          </button>
        </form>
      ) : (
        list
      )}
      {isAgency && (
        <AddForm action={`${projectPath}/features`} label="Add a feature" open={own !== undefined}>
          <Field
            label="Feature"
            name="title"
            value={own?.values.title}
            error={own?.errors.title}
            maxlength={90}
            required
          />
        </AddForm>
      )}
    </section>
  );
};

interface LinksProps extends PlanProps {
  /** For a visitor with the public link, who sees only the demos here. */
  isShared?: boolean;
}

export const Links = (props: LinksProps) => {
  const t = useWords();
  const { projectPath, plan, isAgency, failed, isShared = false } = props;
  const own = failed?.form === 'link' ? failed : undefined;
  const group = (kind: keyof typeof LINK_KINDS, heading: string, empty: string) => {
    const links = plan.links.filter((link) => link.kind === kind);
    const files = kind === 'document' ? plan.files : [];
    return (
      <>
        <h2>{heading}</h2>
        {links.length + files.length === 0 && <p class="empty">{empty}</p>}
        <ul class="rows">
          {links.map(({ id, title, url }) => (
            <li>
              <a href={url} class="row outside-link" rel="noreferrer">
                <bdi>{title}</bdi>
                <span aria-hidden="true">↗</span>
              </a>
              {isAgency && (
                <RemoveForm action={`${projectPath}/links/${id}/remove`} title={title} />
              )}
            </li>
          ))}
          {files.map((file) => (
            <li>
              <FileRow projectPath={projectPath} file={file} />
              {isAgency && (
                <RemoveForm action={`${projectPath}/files/${file.id}/remove`} title={file.name} />
              )}
            </li>
          ))}
        </ul>
      </>
    );
  };
  if (isShared && !plan.links.some(({ kind }) => kind === 'demo')) return null;
  return (
    <section class="card" aria-label={isShared ? t.plan.demos : t.plan.links}>
      {group('demo', t.plan.demos, t.plan.noDemos)}
      {!isShared && group('document', t.plan.documents, t.plan.noDocuments)}
      {isAgency && <UploadForm projectPath={projectPath} />}
      {isAgency && (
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
      )}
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

export const Payment = ({ projectPath, plan, isAgency, failed }: PlanProps) => {
  const t = useWords();
  const { payment } = plan;
  if (!payment && !isAgency) return null;
  const own = failed?.form === 'payment' ? failed : undefined;
  const values = own?.values ?? payment ?? {};
  return (
    <section class="card card-tint stack" aria-labelledby="payment">
      <h2 id="payment">{t.plan.payment}</h2>
      {payment && (
        <>
          <div class="row">
            <bdi>{payment.label || t.plan.paymentFor}</bdi>
            <span class={`pill payment-${payment.status}`}>
              {t.plan.paymentStatus[payment.status]}
            </span>
          </div>
          {payment.status === 'due' && (
            <>
              <a href={payment.url} class="button" rel="noreferrer">
                {t.plan.pay}
              </a>
              <p class="small">{t.plan.payAt(new URL(payment.url).host)}</p>
            </>
          )}
          {isAgency && (
            <form method="post" action={`${projectPath}/payment/status`}>
              <button
                type="submit"
                name="status"
                value={payment.status === 'due' ? 'paid' : 'due'}
                class="button button-light"
              >
                {payment.status === 'due' ? 'Mark as paid' : 'Mark as not paid'}
              </button>
            </form>
          )}
        </>
      )}
      {isAgency && (
        <details open={own !== undefined}>
          <summary>{payment ? 'Change the payment link' : 'Add a payment link'}</summary>
          <form method="post" action={`${projectPath}/payment`} class="stack">
            <Field
              label="What is this payment for?"
              name="label"
              value={values.label}
              error={own?.errors.label}
              maxlength={90}
            />
            <Field
              label="Payment link"
              name="url"
              type="url"
              value={values.url}
              error={own?.errors.url}
            />
            {payment && <p class="small">To remove the button, empty both fields and save.</p>}
            <button type="submit" class="button button-light">
              Save payment link
            </button>
          </form>
        </details>
      )}
    </section>
  );
};
