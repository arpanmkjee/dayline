import type { Project } from '../projects/repository';
import { Field } from '../ui/field';
import { DRAFT_LANGUAGES, type DraftLanguage } from './writer';

export const MAX_NOTE = 1000;

export interface DraftState {
  note: string;
  language: DraftLanguage;
  /** What happened, when it needs words. */
  message?: string;
  error?: string;
}

/** Dayline can read new work, so a note is optional. */
export const hasSource = ({ repository, linearProject }: Project) =>
  repository !== null || linearProject !== null;

interface FormProps {
  project: Project;
  state?: DraftState;
}

/** Above a new update. The draft only fills the fields below, and nobody else sees it. */
export const DraftForm = ({ project, state }: FormProps) => (
  <form
    method="post"
    action={`/projects/${project.id}/updates/draft`}
    class="card card-tint stack draft-form"
  >
    <h2>Start with a draft</h2>
    <p>
      {hasSource(project)
        ? `Dayline reads the new work in ${[project.repository, project.linearProject && 'Linear'].filter(Boolean).join(' and ')} since your last update. A note is optional.`
        : 'Type a few words, and Dayline writes the update. You check it before you publish.'}
    </p>
    <Field
      label={hasSource(project) ? 'Short note (optional)' : 'Short note'}
      name="note"
      value={state?.note}
      error={state?.error}
      maxlength={MAX_NOTE}
      rows={2}
      required={!hasSource(project)}
    />
    <div class="draft-row">
      <Field label="Language of the draft" name="language">
        {Object.entries(DRAFT_LANGUAGES).map(([value, name]) => (
          <option value={value} selected={value === state?.language}>
            {name}
          </option>
        ))}
      </Field>
      <button type="submit" class="button button-light">
        Write the draft
      </button>
    </div>
    {state?.message && <p role="status">{state.message}</p>}
  </form>
);
