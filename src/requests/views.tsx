import { useWords } from '../i18n';
import { AddForm, RemoveForm } from '../plan/views';
import { formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import { Field } from '../ui/field';
import type { Request } from './repository';

interface RowProps {
  request: Request;
  today: string;
  /** The address of the request, for the agency only. */
  path?: string;
}

const RequestRow = ({ request, today, path }: RowProps) => {
  const t = useWords();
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
            ? t.waiting.received(formatDate(receivedOn, t))
            : neededBy && t.waiting.neededBy(formatDate(neededBy, t))}
        </span>
      </div>
      {path && (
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
      )}
    </li>
  );
};

interface ListProps {
  projectPath: string;
  requests: Request[];
  today: string;
  isAgency: boolean;
  failed?: FailedForm;
}

/** The customer sees this only while the agency waits for something. */
export const WaitingList = ({ projectPath, requests, today, isAgency, failed }: ListProps) => {
  const t = useWords();
  const open = requests.filter(({ receivedOn }) => !receivedOn);
  const received = requests.filter(({ receivedOn }) => receivedOn);
  if (open.length === 0 && !isAgency) return null;
  const own = failed?.form === 'request' ? failed : undefined;
  const rows = (items: Request[]) => (
    <ul class="rows">
      {items.map((request) => (
        <RequestRow
          request={request}
          today={today}
          path={isAgency ? `${projectPath}/requests/${request.id}` : undefined}
        />
      ))}
    </ul>
  );
  return (
    <section class={open.length > 0 ? 'card waiting' : 'card'} aria-labelledby="waiting">
      <h2 id="waiting">{isAgency ? 'Waiting for your customer' : t.waiting.title}</h2>
      {open.length === 0 && <p class="empty">You are not waiting for anything.</p>}
      {rows(open)}
      {!isAgency && <p class="small">{t.waiting.hint}</p>}
      {received.length > 0 && (
        <details>
          <summary>
            {t.waiting.allReceived} ({received.length})
          </summary>
          {rows(received)}
        </details>
      )}
      {isAgency && (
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
      )}
    </section>
  );
};
