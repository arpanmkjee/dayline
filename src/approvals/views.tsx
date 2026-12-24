import { useWords } from '../i18n';
import { MessageContent } from '../messages/views';
import { AddForm, RemoveForm } from '../plan/views';
import { formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import { Field } from '../ui/field';
import { MAX_DETAILS } from './form';
import type { Approval } from './repository';

const Details = ({ approval }: { approval: Approval }) => (
  <>
    <strong dir="auto">{approval.title}</strong>
    {approval.details && (
      <MessageContent projectPath="" message={{ body: approval.details, images: [] }} />
    )}
  </>
);

const ApprovedBy = ({ approved }: { approved: NonNullable<Approval['approved']> }) => {
  const t = useWords();
  const person = approved.company ? `${approved.by}${t.comma}${approved.company}` : approved.by;
  return <p class="small approved">{t.approvals.by(person, formatDate(approved.on, t))}</p>;
};

/** One button is enough. It says in whose name it acts. */
const ApproveButton = ({ action, name }: { action: string; name: string }) => {
  const t = useWords().approvals;
  return (
    <form method="post" action={action} class="stack-small">
      <div class="actions">
        <button type="submit" class="button">
          {t.approve}
        </button>
      </div>
      <p class="small">{t.asPerson(name)}</p>
    </form>
  );
};

interface ListProps {
  projectPath: string;
  approvals: Approval[];
  isAgency: boolean;
  /** The customer who can approve here. Empty for the agency and for visitors. */
  approver?: string;
  /** A visitor with the public link can sign in to approve. */
  canSignIn?: boolean;
  failed?: FailedForm;
}

export const ApprovalList = (props: ListProps) => {
  const { projectPath, approvals, isAgency, approver, canSignIn = false, failed } = props;
  const t = useWords().approvals;
  const open = approvals.filter(({ approved }) => !approved);
  const done = approvals.filter(({ approved }) => approved);
  if (approvals.length === 0 && !isAgency) return null;
  const own = failed?.form === 'approval' ? failed : undefined;
  return (
    <section
      class={open.length > 0 ? 'card stack waiting' : 'card stack'}
      aria-labelledby="approvals"
    >
      <h2 id="approvals">{isAgency ? 'Approvals' : open.length > 0 ? t.title : t.done}</h2>
      {approvals.length === 0 && (
        <p>
          Ask your customer to approve a demo or a change. The page keeps the name and the date.
        </p>
      )}
      {open.map((approval) => (
        <div class="stack-small approval">
          <Details approval={approval} />
          {approver !== undefined && (
            <ApproveButton
              action={`${projectPath}/approvals/${approval.id}/approve`}
              name={approver}
            />
          )}
          {canSignIn && <a href={projectPath}>{t.signIn}</a>}
          {isAgency && (
            <div class="row-tools">
              <span class="tool-link">Not approved yet</span>
              <RemoveForm
                action={`${projectPath}/approvals/${approval.id}/remove`}
                title={approval.title}
              />
            </div>
          )}
        </div>
      ))}
      {approver !== undefined && open.length > 0 && <p class="small">{t.notReady}</p>}
      {done.length > 0 && (
        <details open={open.length === 0 && done.length <= 3}>
          <summary>
            {t.done} ({done.length})
          </summary>
          {done.map((approval) => (
            <div class="stack-small approval">
              <Details approval={approval} />
              {approval.approved && <ApprovedBy approved={approval.approved} />}
            </div>
          ))}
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
