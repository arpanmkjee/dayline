import type { Viewer } from '../env';
import { useWords } from '../i18n';
import { Editor, MessageContent } from '../messages/views';
import { formatDate } from '../projects/days';
import type { FailedForm } from '../projects/failed-form';
import type { Project } from '../projects/repository';
import { Field } from '../ui/field';
import { MAX_COMMENT } from '../updates/form';
import { isOpen, type Problem, type ProblemState } from './repository';
import { titleOf } from './title';

interface ItemProps {
  projectPath: string;
  problem: Problem;
  isAgency: boolean;
  /** The reports of this project become issues in Linear. */
  hasLinear: boolean;
  /** False in an archived project. */
  canWrite: boolean;
  failed?: FailedForm;
  today: string;
}

/** For the agency. "Not in the scope" needs an answer, so it has a form of its own. */
const StateTools = ({
  path,
  problem,
  failed,
}: {
  path: string;
  problem: Problem;
  failed?: FailedForm;
}) => {
  const button = (state: ProblemState, label: string) =>
    state !== problem.state && (
      <button type="submit" name="state" value={state} class="button button-light">
        {label}
      </button>
    );
  return (
    <>
      <form method="post" action={`${path}/state`} class="actions">
        {button('in_progress', 'Mark as in progress')}
        {button('fixed', 'Mark as fixed')}
        {button('received', 'Mark as received')}
      </form>
      {problem.state === 'out_of_scope' ? (
        <p class="small">
          Is it extra work? <a href="#approvals">Ask for an approval</a>
        </p>
      ) : (
        <details open={failed !== undefined}>
          <summary>Not in the scope</summary>
          <form method="post" action={`${path}/state`} class="stack-small">
            <Field
              label="Short answer for your customer"
              name="answer"
              value={failed?.values.answer}
              error={failed?.errors.answer}
              maxlength={MAX_COMMENT}
              rows={3}
              required
            />
            <button type="submit" name="state" value="out_of_scope" class="button button-light">
              Mark as not in the scope
            </button>
          </form>
        </details>
      )}
    </>
  );
};

const ProblemItem = (props: ItemProps) => {
  const { projectPath, problem, isAgency, hasLinear, canWrite, failed, today } = props;
  const t = useWords();
  const { id, state, reportedOn, stateOn, issueUrl, messages } = problem;
  const path = `${projectPath}/problems/${id}`;
  const failedComment = failed?.form === `problem-${id}` ? failed : undefined;
  const failedScope = failed?.form === `scope-${id}` ? failed : undefined;
  return (
    <li>
      <details
        class="problem"
        id={`problem-${id}`}
        open={failedComment !== undefined || failedScope !== undefined}
      >
        <summary>
          <span class="problem-title">
            <strong dir="auto">{titleOf(messages[0]?.body ?? '')}</strong>
            <small>
              {t.problems.reported(messages[0]?.authorName ?? '', formatDate(reportedOn, t, today))}
            </small>
          </span>
          <span class={`pill problem-${state}`}>
            {t.problems.states[state]}
            {!isOpen(problem) && `${t.comma}${formatDate(stateOn, t, today)}`}
          </span>
        </summary>
        <div class="problem-body">
          <ul class="comments">
            {messages.map((message) => (
              <li class={`comment comment-${message.authorRole}`}>
                <strong>{message.authorName}</strong> <bdi>{message.authorCompany}</bdi>
                <MessageContent projectPath={projectPath} message={message} />
              </li>
            ))}
          </ul>
          {isAgency && issueUrl && (
            <a href={issueUrl} target="_blank" rel="noopener noreferrer">
              Open in Linear
            </a>
          )}
          {isAgency && hasLinear && !issueUrl && isOpen(problem) && (
            <p class="small">Not in Linear yet. Dayline tries again every hour.</p>
          )}
          {canWrite && !isAgency && state === 'fixed' && (
            <form method="post" action={`${path}/reopen`}>
              <button type="submit" class="button button-light">
                {t.problems.still}
              </button>
            </form>
          )}
          {canWrite && isAgency && (
            <StateTools path={path} problem={problem} failed={failedScope} />
          )}
          {canWrite && (
            <details class="ask" open={failedComment !== undefined}>
              <summary class="button button-light">{t.problems.comment}</summary>
              <form method="post" action={`${path}/comments`} class="comment-form">
                <Editor
                  projectPath={projectPath}
                  images={failedComment?.images}
                  label={t.problems.yourComment}
                  name="comment"
                  rows={3}
                  maxlength={MAX_COMMENT}
                  value={failedComment?.values.comment}
                  error={failedComment?.errors.comment}
                />
                <button type="submit" class="button">
                  {t.updates.send}
                </button>
              </form>
            </details>
          )}
        </div>
      </details>
    </li>
  );
};

interface ProblemsProps {
  project: Project;
  problems: Problem[];
  viewer: Viewer;
  failed?: FailedForm;
  /** For a visitor with the public link, who sees no problems and signs in to report one. */
  isShared: boolean;
  today: string;
}

/**
 * One line, such as "2 open, 5 fixed". A click shows the open problems, and
 * "Show all" the others.
 */
export const Problems = (props: ProblemsProps) => {
  const { project, problems, viewer, failed, isShared, today } = props;
  const t = useWords();
  const canWrite = project.archivedOn === null;
  if (!project.showProblems || (!canWrite && (isShared || problems.length === 0))) return null;
  const projectPath = `/projects/${project.id}`;
  const open = problems.filter(isOpen);
  const closed = problems.filter((problem) => !isOpen(problem));
  const fixed = closed.filter(({ state }) => state === 'fixed');
  const own = failed?.form === 'problem' ? failed : undefined;
  const hasFailed = (shown: Problem[]) =>
    shown.some(({ id }) => failed?.form === `problem-${id}` || failed?.form === `scope-${id}`);
  const rows = (shown: Problem[]) => (
    <ul class="rows">
      {shown.map((problem) => (
        <ProblemItem
          projectPath={projectPath}
          problem={problem}
          isAgency={viewer.role === 'agency'}
          hasLinear={project.linearProject !== null}
          canWrite={canWrite}
          failed={failed}
          today={today}
        />
      ))}
    </ul>
  );
  return (
    <section class="card stack-small problems" aria-labelledby="problems">
      <h2 id="problems">{t.problems.title}</h2>
      {isShared ? (
        <div>
          <a href={`${projectPath}/problems`} class="button button-light">
            {t.problems.signIn}
          </a>
        </div>
      ) : (
        <>
          {problems.length === 0 ? (
            <p>{t.problems.none}</p>
          ) : (
            <details open={hasFailed(problems)}>
              <summary>
                <strong>{t.problems.count(open.length, fixed.length)}</strong>
              </summary>
              {open.length > 0 && rows(open)}
              {closed.length > 0 &&
                (open.length > 0 ? (
                  <details open={hasFailed(closed)}>
                    <summary>{t.problems.all}</summary>
                    {rows(closed)}
                  </details>
                ) : (
                  rows(closed)
                ))}
            </details>
          )}
          {canWrite && (
            <details class="ask" open={own !== undefined}>
              <summary class="button button-light">{t.problems.report}</summary>
              <form
                method="post"
                action={`${projectPath}/problems`}
                class="comment-form"
                id="report-problem"
              >
                <Editor
                  projectPath={projectPath}
                  images={own?.images}
                  label={t.problems.what}
                  name="problem"
                  rows={3}
                  maxlength={MAX_COMMENT}
                  value={own?.values.problem}
                  error={own?.errors.problem}
                />
                <button type="submit" class="button">
                  {t.updates.send}
                </button>
              </form>
            </details>
          )}
        </>
      )}
    </section>
  );
};
