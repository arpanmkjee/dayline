import type { Feature, Phase, Plan } from './repository';

export interface PhaseGroup {
  /** Null for the features that are in no phase. */
  phase: Phase | null;
  features: Feature[];
  done: number;
  total: number;
  state: 'planned' | 'current' | 'started' | 'done';
}

const isDone = ({ done, total }: PhaseGroup) => total > 0 && done === total;
const isStarted = ({ phase, features, done }: PhaseGroup) =>
  done > 0 || phase?.source?.isStarted || features.some(({ status }) => status === 'in_progress');

/** Another tool counts its own work. Without it, the features count. */
const countOf = (phase: Phase | null, features: Feature[]) =>
  phase?.source?.total
    ? { done: phase.source.done, total: phase.source.total }
    : { done: features.filter(({ status }) => status === 'done').length, total: features.length };

const groupOf = (phase: Phase | null, features: Feature[]): PhaseGroup => ({
  phase,
  features,
  ...countOf(phase, features),
  state: 'planned',
});

/** What the customer sees: no hidden phases, and nothing that is in them. */
export function withoutHidden(plan: Plan): Plan {
  const hidden = plan.phases.filter(({ isHidden }) => isHidden).map(({ id }) => id);
  return {
    ...plan,
    phases: plan.phases.filter(({ isHidden }) => !isHidden),
    features: plan.features.filter(({ phaseId }) => !phaseId || !hidden.includes(phaseId)),
  };
}

/**
 * The features by phase, in the order of the phases. The features say which
 * phase is the current one, so the agency has nothing more to keep up to date:
 * it is the first one with open work that has started, or else the first one
 * with open work. While the project does not run, there is no current phase.
 */
export function groupByPhase(
  { phases, features }: Pick<Plan, 'phases' | 'features'>,
  isRunning: boolean,
): PhaseGroup[] {
  const groups = phases.map((phase) =>
    groupOf(
      phase,
      features.filter(({ phaseId }) => phaseId === phase.id),
    ),
  );
  const open = groups.filter((group) => group.total > 0 && !isDone(group));
  const current = isRunning ? (open.find(isStarted) ?? open[0]) : undefined;
  for (const group of groups) {
    if (isDone(group)) group.state = 'done';
    else if (group === current) group.state = 'current';
    else if (isStarted(group)) group.state = 'started';
  }
  const others = features.filter(({ phaseId }) => phaseId === null);
  return others.length > 0 ? [...groups, groupOf(null, others)] : groups;
}

/** The next phase that has a date and is not ready, for a project without other dates. */
export const nextPhase = (plan: Pick<Plan, 'phases' | 'features'>, today: string) =>
  groupByPhase(plan, true).find(
    ({ phase, state }) => phase?.endsOn && phase.endsOn >= today && state !== 'done',
  )?.phase;
