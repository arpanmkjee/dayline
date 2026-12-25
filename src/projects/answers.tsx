import type { Milestone } from '../plan/repository';
import { describeMilestone } from '../plan/views';
import type { Request } from '../requests/repository';
import type { Update } from '../updates/repository';
import { formatDate } from './days';
import type { Project } from './repository';
import { nextMilestone } from './status';

interface AnswersProps {
  project: Project;
  milestones: Milestone[];
  requests: Request[];
  updates: Update[];
  today: string;
  /** Where the customer answers, or nothing when nobody can write. */
  answerPath?: string;
}

const News = ({ updates, today }: Pick<AnswersProps, 'updates' | 'today'>) => {
  const newest = updates.find(({ publishedOn }) => publishedOn);
  return (
    <section class="answer" aria-labelledby="answer-new">
      <h2 id="answer-new">What is new?</h2>
      {newest?.publishedOn ? (
        <>
          <p class="answer-text">
            <a href={`#update-${newest.id}`}>{newest.title}</a>
          </p>
          <strong class="answer-end">
            {newest.publishedOn === today ? 'Today' : formatDate(newest.publishedOn)}
          </strong>
        </>
      ) : (
        <p class="answer-text">The first update comes soon</p>
      )}
    </section>
  );
};

const Next = ({ project, milestones, today }: Omit<AnswersProps, 'requests' | 'updates'>) => {
  const next = project.finishedOn ? undefined : nextMilestone(milestones, today);
  const when = next && describeMilestone(next, today);
  return (
    <section class="answer" aria-labelledby="answer-next">
      <h2 id="answer-next">What is next?</h2>
      {next ? (
        <>
          <p class="answer-text">{next.title}</p>
          <strong class="answer-end">
            {when === 'Today' ? when : `${formatDate(next.date)}, ${when?.toLowerCase()}`}
          </strong>
        </>
      ) : (
        <p class="answer-text">{project.finishedOn ? 'The work is done' : 'No dates left'}</p>
      )}
    </section>
  );
};

const Needed = ({ request, today }: { request: Request; today: string }) => {
  const { neededBy } = request;
  if (!neededBy) return null;
  return (
    <strong class={neededBy < today ? 'date-late' : undefined}>
      Needed by {formatDate(neededBy)}
    </strong>
  );
};

const Needs = ({ requests, today, answerPath }: Omit<AnswersProps, 'milestones' | 'updates'>) => {
  const [first, ...others] = requests.filter(({ receivedOn }) => !receivedOn);
  const received = requests.filter(({ receivedOn }) => receivedOn);
  return (
    <section class={first ? 'answer answer-needed' : 'answer'} aria-labelledby="answer-need">
      <h2 id="answer-need">What do you need from me?</h2>
      <p class="answer-text">{first ? first.title : 'Nothing now'}</p>
      {first && (
        <div class="answer-end row">
          <Needed request={first} today={today} />
          {answerPath && (
            <a href={answerPath} class="button">
              Answer
            </a>
          )}
        </div>
      )}
      {others.length > 0 && (
        <ul class="rows">
          {others.map((request) => (
            <li>
              {request.title}
              <br />
              <Needed request={request} today={today} />
            </li>
          ))}
        </ul>
      )}
      {received.length > 0 && (
        <details class="small">
          <summary>Already received ({received.length})</summary>
          <ul class="plain-list">
            {received.map(({ title }) => (
              <li>{title}</li>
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
