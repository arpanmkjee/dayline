import type { Child } from 'hono/jsx';
import { useWords } from '../i18n';
import { MessageContent } from '../messages/views';
import { AddForm, RemoveForm } from '../plan/views';
import { formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import { Field } from '../ui/field';
import { MAX_DETAILS } from './form';
import type { Approval } from './repository';

const Details = ({ body }: { body: string }) => (
  <MessageContent projectPath="" message={{ body, images: [] }} />
);

interface ApprovalCardProps {
  projectId: string;
  approval: Approval;
  /** The signed-in customer. Without one, the button leads to the sign-in. */
  approver?: string;
  /** Something else that the person can do. */
  children?: Child;
}

/** One button is enough. It says in whose name it acts. */
export const OpenApproval = ({ projectId, approval, approver, children }: ApprovalCardProps) => {
  const t = useWords().approvals;
  const path = `/projects/${projectId}/approvals/${approval.id}`;
  return (
    <div class="stack-small approval">
      <p class="answer-text" dir="auto">
        {approval.title}
      </p>
      {approval.details && <Details body={approval.details} />}
      {approver === undefined ? (
        <div class="actions">
          <a href={path} class="button">
            {t.signIn}
          </a>
          {children}
        </div>
      ) : (
        <form method="post" action={`${path}/approve`} class="stack-small">
          <div class="actions">
            <button type="submit" class="button">
              {t.approve}
            </button>
            {children}
          </div>
          <p class="small">{t.asPerson(approver)}</p>
        </form>
      )}
    </div>
  );
};

const Approved = ({ approvals }: { approvals: Approval[] }) => {
  const t = useWords();
  return (
    <ul class="rows">
      {approvals.map(({ title, details, approved }) => (
        <li class="stack-small">
          <strong dir="auto">{title}</strong>
          {details && <Details body={details} />}
          {approved && (
            <p class="small approved">
              {t.approvals.by(
                [approved.by, approved.company].filter(Boolean).join(t.comma),
                formatDate(approved.on, t),
              )}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
};

/** For the customer, on one line. A click shows what they approved, with the name and the date. */
export const ApprovedList = ({ approvals }: { approvals: Approval[] }) => {
  const t = useWords().approvals;
  const done = approvals.filter(({ approved }) => approved);
  if (done.length === 0) return null;
  return (
    <section class="card" aria-labelledby="approved">
      <details>
        <summary>
          <strong id="approved">
            {t.done} ({done.length})
          </strong>
        </summary>
        <Approved approvals={done} />
      </details>
    </section>
  );
};

interface RequestsProps {
  projectPath: string;
  approvals: Approval[];
  /** False for an archived project. */
  isAgency: boolean;
  failed?: FailedForm;
}

/** For the agency. The customer sees the open ones in the answers at the top of the page. */
export const ApprovalRequests = ({ projectPath, approvals, isAgency, failed }: RequestsProps) => {
  const open = approvals.filter(({ approved }) => !approved);
  const done = approvals.filter(({ approved }) => approved);
  const own = failed?.form === 'approval' ? failed : undefined;
  if (approvals.length === 0 && !isAgency) return null;
  return (
    <section
      class={open.length > 0 ? 'card stack waiting' : 'card stack'}
      aria-labelledby="approvals"
    >
      <h2 id="approvals">Approvals</h2>
      {approvals.length === 0 && (
        <p>
          Ask your customer to approve a demo or a change. The page keeps the name and the date.
        </p>
      )}
      {open.map(({ id, title, details }) => (
        <div class="stack-small approval">
          <strong dir="auto">{title}</strong>
          {details && <Details body={details} />}
          <div class="row-tools">
            <span class="tool-link">Not approved yet</span>
            {isAgency && (
              <RemoveForm action={`${projectPath}/approvals/${id}/remove`} title={title} />
            )}
          </div>
        </div>
      ))}
      {done.length > 0 && (
        <details open={open.length === 0 && done.length <= 3}>
          <summary>Approved ({done.length})</summary>
          <Approved approvals={done} />
        </details>
      )}
      {isAgency && (
        <AddForm
          action={`${projectPath}/approvals`}
          label="Ask for an approval"
          open={own !== undefined}
        >
          <Field
            label="What does your customer approve?"
            name="title"
            value={own?.values.title}
            error={own?.errors.title}
            maxlength={90}
            required
          />
          <Field
            label="Details, such as the link to the demo or the new price (optional)"
            name="details"
            value={own?.values.details}
            error={own?.errors.details}
            maxlength={MAX_DETAILS}
            rows={3}
          />
          <p class="small">
            Each person at your customer gets an email. They sign in and click one button. You
            cannot change the text later.
          </p>
        </AddForm>
      )}
    </section>
  );
};
