import { useWords } from '../i18n';
import type { FailedForm } from '../projects/failed-form';
import { Field } from '../ui/field';
import { MOVE_TO } from './form';
import { PhaseTitle } from './phase-title';
import type { PhaseGroup } from './phases';
import { FEATURE_STATUSES, type Feature, type Phase } from './repository';
import { AddForm, Options, type PlanProps, RemoveForm, UNSEEN } from './views';

/** The form of the list. The controls name it, because the phases have forms of their own. */
const LIST_FORM = 'feature-list';

interface FeaturesProps extends PlanProps {
  groups: PhaseGroup[];
  /** For the agency: what is wrong with the tool that fills the phases. */
  sourceProblem: string | null;
}

const FeatureTools = ({ features, phases }: { features: Feature[]; phases: Phase[] }) => (
  <ul class="rows">
    {features.map(({ id, title, status, phaseId }) => (
      <li class="row">
        <bdi>{title}</bdi>
        <select
          name={`status-${id}`}
          form={LIST_FORM}
          aria-label={`Status of ${title}`}
          class={`status status-${status}`}
        >
          <Options of={FEATURE_STATUSES} selected={status} />
          {phases.length > 0 && (
            <optgroup label="Move to">
              {phases
                .filter((phase) => phase.id !== phaseId)
                .map((phase) => (
                  <option value={MOVE_TO + phase.id}>{phase.title}</option>
                ))}
              {phaseId && <option value={MOVE_TO}>No phase</option>}
            </optgroup>
          )}
          <option value="remove">Remove</option>
        </select>
      </li>
    ))}
  </ul>
);

const PhaseFields = ({ phase, failed }: { phase?: Phase; failed?: FailedForm }) => (
  <>
    <Field
      label="Name of the phase"
      name="title"
      value={failed?.values.title ?? phase?.title}
      error={failed?.errors.title}
      maxlength={90}
      required
    />
    <Field
      label="Planned for (optional)"
      name="date"
      type="date"
      value={failed?.values.date ?? phase?.endsOn ?? undefined}
      error={failed?.errors.date}
    />
  </>
);

const PhaseTools = ({
  projectPath,
  phase,
  isFirst,
  failed,
}: {
  projectPath: string;
  phase: Phase;
  isFirst: boolean;
  failed?: FailedForm;
}) => {
  const path = `${projectPath}/phases/${phase.id}`;
  return (
    <div class="row-tools">
      <details open={failed !== undefined}>
        <summary aria-label={`Change ${phase.title}`}>Change</summary>
        <form method="post" action={path} class="stack-small">
          <PhaseFields phase={phase} failed={failed} />
          <div class="actions">
            <button type="submit" class="button button-light">
              Save phase
            </button>
            {!isFirst && !phase.source && (
              <button type="submit" name="move" value="up" class="button button-light">
                Move up
              </button>
            )}
          </div>
        </form>
        {(phase.source || phase.isHidden) && (
          <form method="post" action={`${path}/hidden`}>
            <button
              type="submit"
              name="hidden"
              value={phase.isHidden ? 'no' : 'yes'}
              class="button button-light"
            >
              {phase.isHidden ? 'Show to customer' : 'Hide from customer'}
              <span class="visually-hidden">: {phase.title}</span>
            </button>
          </form>
        )}
      </details>
      {!phase.source && !phase.isHidden && (
        <RemoveForm action={`${path}/remove`} title={phase.title} />
      )}
    </div>
  );
};

/** For the agency: every phase is open, and each one can change. */
const FeatureEditor = (props: Omit<FeaturesProps, 'sourceProblem'>) => {
  const { projectPath, plan, today, failed, groups } = props;
  const { features, phases } = plan;
  const own = failed?.form === 'feature' ? failed : undefined;
  const ownPhase = failed?.form === 'phase' ? failed : undefined;
  const chosen = own?.values.phase ?? groups.find(({ state }) => state === 'current')?.phase?.id;
  return (
    <>
      {phases.length === 0 ? (
        <FeatureTools features={features} phases={phases} />
      ) : (
        <ol class="phases">
          {groups.map((group) => (
            <li class={`phase phase-${group.state}`}>
              <div class="row">
                <PhaseTitle group={group} today={today} />
              </div>
              {group.phase?.isHidden && <p class="small">Hidden from your customer</p>}
              {group.phase && (
                <PhaseTools
                  projectPath={projectPath}
                  phase={group.phase}
                  isFirst={group === groups[0]}
                  failed={failed?.form === `phase-${group.phase.id}` ? failed : undefined}
                />
              )}
              <FeatureTools features={group.features} phases={phases} />
            </li>
          ))}
        </ol>
      )}
      {features.length > 0 && (
        <form
          method="post"
          action={`${projectPath}/features/status`}
          id={LIST_FORM}
          class="save-features"
        >
          <button type="submit" class="button button-light">
            Save features
          </button>
        </form>
      )}
      <AddForm action={`${projectPath}/features`} label="Add a feature" open={own !== undefined}>
        <Field
          label="Feature"
          name="title"
          value={own?.values.title}
          error={own?.errors.title}
          maxlength={90}
          required
        />
        {phases.length > 0 && (
          <Field label="Phase" name="phase">
            {phases.map(({ id, title }) => (
              <option value={id} selected={id === chosen}>
                {title}
              </option>
            ))}
            <option value="" selected={chosen === ''}>
              No phase
            </option>
          </Field>
        )}
      </AddForm>
      <AddForm action={`${projectPath}/phases`} label="Add a phase" open={ownPhase !== undefined}>
        {phases.length === 0 && (
          <p class="small">For a longer project. Your customer sees the phases as a roadmap.</p>
        )}
        <PhaseFields failed={ownPhase} />
      </AddForm>
    </>
  );
};

const FeatureRows = ({ features }: { features: Feature[] }) => {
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

/** What the customer gets. In a project with phases, the customer sees the roadmap instead. */
export const Features = ({ sourceProblem, ...props }: FeaturesProps) => {
  const t = useWords();
  const { plan, isAgency } = props;
  const isEmpty = plan.features.length + plan.phases.length === 0;
  if (isEmpty && !isAgency) return null;
  return (
    <section class="card" aria-labelledby="features">
      <h2 id="features">{isAgency ? 'Features' : t.plan.features}</h2>
      {isEmpty && <p class="empty">There are no features yet. {UNSEEN}</p>}
      {isAgency && sourceProblem && (
        <p class="date-late">
          {sourceProblem} Check its address in "Edit project", and the key LINEAR_API_KEY.
        </p>
      )}
      {isAgency ? <FeatureEditor {...props} /> : <FeatureRows features={plan.features} />}
    </section>
  );
};
