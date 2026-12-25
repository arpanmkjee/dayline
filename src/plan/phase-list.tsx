import { useWords } from '../i18n';
import { PhaseTitle } from './phase-title';
import type { PhaseGroup } from './phases';
import type { Feature } from './repository';

export const FeatureRows = ({ features }: { features: Feature[] }) => {
  const t = useWords();
  return (
    <ul class="rows">
      {features.map(({ title, status }) => (
        <li class="row">
          <bdi>{title}</bdi>
          <span class={`pill status-${status}`}>{t.plan.featureStatus[status]}</span>
        </li>
      ))}
    </ul>
  );
};

/** For the customer: the current phase is open, and the others open with a click. */
export const PhaseList = ({ groups, today }: { groups: PhaseGroup[]; today: string }) => (
  <ol class="phases">
    {groups.map((group) => (
      <li class={`phase phase-${group.state}`}>
        {group.features.length > 0 ? (
          <details open={group.state === 'current'}>
            <summary>
              <span class="row">
                <PhaseTitle group={group} today={today} />
              </span>
            </summary>
            <FeatureRows features={group.features} />
          </details>
        ) : (
          <div class="row">
            <PhaseTitle group={group} today={today} />
          </div>
        )}
      </li>
    ))}
  </ol>
);
