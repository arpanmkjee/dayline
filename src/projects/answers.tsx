import type { Approval } from '../approvals/repository';
import { OpenApproval } from '../approvals/views';
import { lowerFirst, useWords } from '../i18n';
import { askedPayments, paymentTitle } from '../plan/payments';
import type { Payment, Plan } from '../plan/repository';
import { describeMilestone, PayButton } from '../plan/views';
import type { Request } from '../requests/repository';
import type { Update } from '../updates/repository';
import { formatDate } from './days';
import type { Project } from './repository';
import { nextStep } from './status';

interface AnswersProps {
  project: Project;
  plan: Plan;
  requests: Request[];
  approvals: Approval[];
  /** The signed-in customer. Empty for a visitor, who must sign in to approve. */
  approver?: string;
  updates: Update[];
  today: string;
  /** Where the customer answers, or nothing when nobody can write. */
  answerPath?: string;
  /** For a visitor, when the agency asks for a payment: where they sign in to pay. */
  payPath?: string;
}

const News = ({ updates, today }: Pick<AnswersProps, 'updates' | 'today'>) => {
  const t = useWords();
  const newest = updates.find(({ publishedOn }) => publishedOn);
  return (
    <section class="answer" aria-labelledby="answer-new">
      <h2 id="answer-new">{t.answers.new}</h2>
      {newest?.publishedOn ? (
        <>
          <p class="answer-text" dir="auto">
            <a href={`#update-${newest.id}`}>{newest.title}</a>
          </p>
          <strong class="answer-end">
            {newest.publishedOn === today ? t.days.today : formatDate(newest.publishedOn, t, today)}
          </strong>
        </>
      ) : (
        <p class="answer-text">{t.answers.first}</p>
      )}
    </section>
  );
};

const Next = ({ plan, today }: Pick<AnswersProps, 'plan' | 'today'>) => {
  const t = useWords();
  const next = nextStep(plan, today, t);
  const when = next && describeMilestone({ status: 'planned', ...next }, today, t);
  return (
    <section class="answer" aria-labelledby="answer-next">
      <h2 id="answer-next">{t.answers.next}</h2>
      {next ? (
        <>
          <p class="answer-text" dir="auto">
            {next.title}
          </p>
          <strong class="answer-end">
            {when === t.days.today
              ? when
              : `${formatDate(next.date, t, today)}${t.comma}${lowerFirst(when ?? '')}`}
          </strong>
        </>
      ) : (
        <p class="answer-text">{t.projects.noDates}</p>
      )}
    </section>
  );
};

const Needed = ({ request, today }: { request: Request; today: string }) => {
  const t = useWords();
  const { neededBy } = request;
  if (!neededBy) return null;
  return (
    <strong class={neededBy < today ? 'date-late' : undefined}>
      {t.waiting.neededBy(formatDate(neededBy, t, today))}
    </strong>
  );
};

const OpenPayment = ({ projectPath, payment }: { projectPath: string; payment: Payment }) => {
  const t = useWords();
  return (
    <div class="stack-small approval">
      <p class="answer-text" dir="auto">
        {paymentTitle(payment.label, t)}
      </p>
      {payment.amount && (
        <strong>
          <bdi>{payment.amount}</bdi>
        </strong>
      )}
      <PayButton projectPath={projectPath} payment={payment} />
    </div>
  );
};

/** A visitor learns that there is a payment, but not for what or how much. */
const ClosedPayment = ({ path }: { path: string }) => {
  const t = useWords().plan;
  return (
    <div class="stack-small approval">
      <p class="answer-text">{t.payment}</p>
      <div class="actions">
        <a href={path} class="button">
          {t.openWithEmail}
        </a>
      </div>
    </div>
  );
};

/** An approval, a payment or a request that is still open. */
export const isNeeded = ({
  approvals,
  plan,
  requests,
  payPath,
}: Pick<AnswersProps, 'approvals' | 'plan' | 'requests' | 'payPath'>) =>
  payPath !== undefined ||
  askedPayments(plan.payments).length > 0 ||
  approvals.some(({ approved }) => !approved) ||
  requests.some(({ receivedOn }) => !receivedOn);

export const Needs = (props: Omit<AnswersProps, 'updates'>) => {
  const { project, plan, today, answerPath, approver, payPath } = props;
  const t = useWords();
  const approvals = props.approvals.filter(({ approved }) => !approved);
  const requests = props.requests.filter(({ receivedOn }) => !receivedOn);
  const payments = askedPayments(plan.payments);
  const hasButton = approvals.length + payments.length > 0 || payPath !== undefined;
  const isOpen = isNeeded(props);
  // The most important thing is large. An approval or a payment takes one click, so it comes first.
  const first = hasButton ? undefined : requests[0];
  const others = requests.filter((request) => request !== first);
  return (
    <section
      class={isOpen ? 'answer answer-needed' : 'answer'}
      id="approvals"
      aria-labelledby="answer-need"
    >
      <h2 id="answer-need">{t.answers.need}</h2>
      {!isOpen && <p class="answer-text">{t.answers.nothing}</p>}
      {approvals.map((approval) => (
        <OpenApproval projectId={project.id} approval={approval} approver={approver}>
          {answerPath && approver !== undefined && <a href={answerPath}>{t.updates.question}</a>}
        </OpenApproval>
      ))}
      {payments.map((payment) => (
        <OpenPayment projectPath={`/projects/${project.id}`} payment={payment} />
      ))}
      {payPath && <ClosedPayment path={payPath} />}
      {first && (
        <>
          <p class="answer-text" dir="auto">
            {first.title}
          </p>
          <div class="answer-end row">
            <Needed request={first} today={today} />
            {answerPath && (
              <a href={answerPath} class="button">
                {t.answers.answer}
              </a>
            )}
          </div>
        </>
      )}
      {others.length > 0 && (
        <ul class="rows">
          {others.map((request) => (
            <li>
              <bdi>{request.title}</bdi>
              <br />
              <Needed request={request} today={today} />{' '}
              {answerPath && <a href={answerPath}>{t.answers.answer}</a>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/**
 * The three questions of a customer, answered before they scroll. What they must
 * do comes first, so that its button is on the first screen of a phone. A
 * finished project has `Finish`.
 */
export const Answers = (props: AnswersProps) => {
  const isOpen = !props.project.archivedOn;
  const needsFirst = isOpen && isNeeded(props);
  return (
    <div class="answers">
      {needsFirst && <Needs {...props} />}
      <News {...props} />
      <Next {...props} />
      {isOpen && !needsFirst && <Needs {...props} />}
    </div>
  );
};
