import type { Bindings } from '../env';
import { todayIn } from '../projects/days';
import type { Project } from '../projects/repository';
import { announceFixed } from './notices';
import { type ProblemState, setProblemState } from './repository';

/** What happened to the email. Only "fixed" sends one. */
export type StateResult = 'unchanged' | 'changed' | 'emailed' | 'nobody to email' | 'email failed';

/**
 * The one place where the agency changes the state of a problem, also when the
 * change comes from another tool. The customer gets an email when it is fixed.
 * An email that fails does not stop the change.
 */
export async function changeProblemState(
  env: Bindings,
  origin: string,
  project: Project,
  problemId: string,
  state: ProblemState,
): Promise<StateResult> {
  const day = todayIn(env.TIME_ZONE);
  const changed = await setProblemState(env.DB, project.id, problemId, state, day);
  if (!changed) return 'unchanged';
  if (state !== 'fixed') return 'changed';
  try {
    const count = await announceFixed(env, origin, project, { id: problemId, ...changed });
    return count > 0 ? 'emailed' : 'nobody to email';
  } catch (cause) {
    console.error('The email about a fixed problem was not sent.', cause);
    return 'email failed';
  }
}
