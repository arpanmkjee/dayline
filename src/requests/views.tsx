import { AddForm, RemoveForm } from '../plan/views';
import { formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import { Field } from '../ui/field';
import type { Request } from './repository';

interface RowProps {
  request: Request;
  today: string;
  /** The address of the request. */
  path: string;
}

const RequestRow = ({ request, today, path }: RowProps) => {
  const { title, neededBy, receivedOn } = request;
  const isLate = !receivedOn && neededBy !== null && neededBy < today;
  return (
    <li>
      <div class="row">
        <span>
          <strong dir="auto">{title}</strong>
        </span>
        <span class={isLate ? 'row-end date-late' : 'row-end'}>
          {receivedOn
            ? `Received ${formatDate(receivedOn)}`
            : neededBy && `Needed by ${formatDate(neededBy)}`}
        </span>
      </div>
      <div class="row-tools">
        <form method="post" action={`${path}/received`}>
          <button
            type="submit"
            name="received"
            value={receivedOn ? 'no' : 'yes'}
            class="link-button"
          >
            {receivedOn ? 'Not received' : 'Received'}
            <span class="visually-hidden">: {title}</span>
          </button>
        </form>
        <RemoveForm action={`${path}/remove`} title={title} />
      </div>
    </li>
  );
};

interface ListProps {
  projectPath: string;
  requests: Request[];
  today: string;
  failed?: FailedForm;
  /** The customer sees a payment there too. */
  asksPayment: boolean;
}

/** For the agency. The customer sees the same in the answers at the top of the page. */
export const WaitingList = ({ projectPath, requests, today, failed, asksPayment }: ListProps) => {
  const open = requests.filter(({ receivedOn }) => !receivedOn);
  const received = requests.filter(({ receivedOn }) => receivedOn);
  const own = failed?.form === 'request' ? failed : undefined;
  const rows = (items: Request[]) => (
    <ul class="rows">
      {items.map((request) => (
        <RequestRow
          request={request}
          today={today}
          path={`${projectPath}/requests/${request.id}`}
        />
      ))}
    </ul>
  );
  return (
    <section class={open.length > 0 ? 'card waiting' : 'card'} aria-labelledby="waiting">
      <h2 id="waiting">Waiting for your customer</h2>
      {open.length === 0 && !asksPayment && <p class="empty">You are not waiting for anything.</p>}
      {asksPayment && <p>You asked for a payment. See "Payment" below.</p>}
      {rows(open)}
      {received.length > 0 && (
        <details>
          <summary>Already received ({received.length})</summary>
          {rows(received)}
        </details>
      )}
      <AddForm
        action={`${projectPath}/requests`}
        label="Ask for something"
        open={own !== undefined}
      >
        <Field
          label="What do you need?"
          name="title"
          value={own?.values.title}
          error={own?.errors.title}
          maxlength={90}
          required
        />
        <Field
          label="Needed by (optional)"
          name="neededBy"
          type="date"
          value={own?.values.neededBy}
          error={own?.errors.neededBy}
        />
      </AddForm>
    </section>
  );
};
