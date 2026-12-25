import { useWords } from '../i18n';
import { formatDate } from '../projects/days';
import type { PhaseGroup } from './phases';

/** The name of a phase, its date and how far it is. */
export const PhaseTitle = ({ group, today }: { group: PhaseGroup; today: string }) => {
  const words = useWords();
  const t = words.plan;
  const { phase, state, done, total } = group;
  return (
    <>
      <span>
        {state === 'current' && <small class="phase-now">{t.now}</small>}
        <strong>
          <bdi>{phase?.title ?? t.otherFeatures}</bdi>
        </strong>
        {phase?.endsOn && state !== 'done' && (
          <small class={phase.endsOn < today ? 'date-late' : undefined}>
            {t.readyBy(formatDate(phase.endsOn, words, today))}
          </small>
        )}
      </span>
      {(phase || done > 0) &&
        (state === 'done' || state === 'planned' ? (
          <span class={`pill status-${state}`}>{t.featureStatus[state]}</span>
        ) : (
          <span class="phase-count">{t.partsReady(done, total)}</span>
        ))}
    </>
  );
};
