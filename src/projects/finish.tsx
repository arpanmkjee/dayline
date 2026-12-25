import type { Approval } from '../approvals/repository';
import { useWords } from '../i18n';
import type { Plan } from '../plan/repository';
import type { Request } from '../requests/repository';
import type { Update } from '../updates/repository';
import { Needs } from './answers';
import { daysTaken, formatDate } from './days';
import type { Project } from './repository';
import { type Result, resultOf } from './status';

interface FinishProps {
  project: Project;
  plan: Plan;
  updates: Update[];
  requests: Request[];
  approvals: Approval[];
  approver?: string;
  answerPath?: string;
  today: string;
  isAgency: boolean;
}

/** How a finished project went. It takes the place of the three answers. */
export const Finish = (props: FinishProps) => {
  const { project, plan, requests, approvals, today, isAgency } = props;
  const t = useWords();
  const { startDate, dayCount, finishedOn, archivedOn } = project;
  if (!finishedOn) return null;
  const updateCount = props.updates.filter(({ publishedOn }) => publishedOn).length;
  const { milestones } = plan;
  const results = milestones.map(resultOf);
  const count = (result: Result) => results.filter((item) => item === result).length;
  const others = (['moved', 'late', 'open'] as const)
    .filter((result) => count(result) > 0)
    .map((result) => t.finish[result](count(result)));
  // The customer can still owe something, such as an approval.
  const isNeeded =
    approvals.some(({ approved }) => !approved) || requests.some(({ receivedOn }) => !receivedOn);
  return (
    <div class="answers">
      <section class="answer" aria-labelledby="finish-days">
        <h2 id="finish-days">{t.finish.time}</h2>
        <p class="answer-text">{t.finish.days(daysTaken(startDate, finishedOn))}</p>
        <strong class="answer-end">
          {dayCount === null
            ? t.finish.started(formatDate(startDate, t, today))
            : t.finish.planned(dayCount)}
        </strong>
      </section>
      <section class="answer" aria-labelledby="finish-updates">
        <h2 id="finish-updates">{t.finish.news}</h2>
        <p class="answer-text">
          {updateCount > 0 ? (
            <a href="#updates">{t.finish.updates(updateCount)}</a>
          ) : (
            t.projects.noUpdates
          )}
        </p>
      </section>
      {milestones.length > 0 && (
        <section class="answer" aria-labelledby="finish-dates">
          <h2 id="finish-dates">{t.finish.dates}</h2>
          <p class="answer-text">
            <a href="#dates">{t.finish.kept(count('kept'), milestones.length)}</a>
          </p>
          {others.length > 0 && <strong class="answer-end">{others.join(t.comma)}</strong>}
          {isAgency && !archivedOn && count('open') > 0 && (
            <p class="small">Say below what happened on each date. Your customer sees this too.</p>
          )}
        </section>
      )}
      {!isAgency && !archivedOn && isNeeded && <Needs {...props} />}
    </div>
  );
};
