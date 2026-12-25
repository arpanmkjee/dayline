import type { Approval } from '../approvals/repository';
import { OpenApproval } from '../approvals/views';
import { lowerFirst, useWords } from '../i18n';
import { nextPhase } from '../plan/phases';
import type { Plan } from '../plan/repository';
import { describeMilestone } from '../plan/views';
import type { Request } from '../requests/repository';
import type { Update } from '../updates/repository';
import { formatDate } from './days';
import type { Project } from './repository';
import { nextMilestone } from './status';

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

const Next = ({ project, plan, today }: Pick<AnswersProps, 'project' | 'plan' | 'today'>) => {
  const t = useWords();
  const milestone = project.finishedOn ? undefined : nextMilestone(plan.milestones, today);
  const phase = project.finishedOn || milestone ? undefined : nextPhase(plan, today);
  const next =
    milestone ?? (phase?.endsOn ? { title: phase.title, date: phase.endsOn } : undefined);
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
        <p class="answer-text">{project.finishedOn ? t.answers.done : t.projects.noDates}</p>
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

const Needs = (props: Omit<AnswersProps, 'plan' | 'updates'>) => {
  const { project, today, answerPath, approver } = props;
  const t = useWords();
  const approvals = props.approvals.filter(({ approved }) => !approved);
  const requests = props.requests.filter(({ receivedOn }) => !receivedOn);
  const received = props.requests.filter(({ receivedOn }) => receivedOn);
  const isNeeded = approvals.length + requests.length > 0;
  // The most important thing is large. An approval takes one click, so it comes first.
  const first = approvals.length > 0 ? undefined : requests[0];
  const others = requests.filter((request) => request !== first);
  return (
    <section
      class={isNeeded ? 'answer answer-needed' : 'answer'}
      id="approvals"
      aria-labelledby="answer-need"
    >
      <h2 id="answer-need">{t.answers.need}</h2>
      {!isNeeded && <p class="answer-text">{t.answers.nothing}</p>}
      {approvals.map((approval) => (
        <OpenApproval projectId={project.id} approval={approval} approver={approver}>
          {answerPath && approver !== undefined && <a href={answerPath}>{t.updates.question}</a>}
        </OpenApproval>
      ))}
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
              <Needed request={request} today={today} />
            </li>
          ))}
        </ul>
      )}
      {received.length > 0 && (
        <details class="small">
          <summary>
            {t.waiting.allReceived} ({received.length})
          </summary>
          <ul class="plain-list">
            {received.map(({ title }) => (
              <li dir="auto">{title}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
};

/** The three questions of a customer, answered before they scroll. */
export const Answers = (props: AnswersProps) => (
  <div class="answers">
    <News {...props} />
    <Next {...props} />
    {!props.project.archivedOn && <Needs {...props} />}
  </div>
);
