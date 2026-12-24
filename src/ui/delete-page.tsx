import type { Child } from 'hono/jsx';
import { Field } from './field';

interface DeletePageProps {
  /** What is deleted, such as "project". */
  kind: string;
  name: string;
  /** The address of this page, which also takes the form. */
  action: string;
  back: string;
  error?: string;
  /** What else goes with it. */
  children: Child;
}

/** People must type the name, because nobody can undo this. */
export const DeletePage = ({ kind, name, action, back, error, children }: DeletePageProps) => (
  <>
    <h1>
      Delete {kind} {name}
    </h1>
    <form method="post" action={action} class="card stack">
      {children}
      <p>
        <strong>You cannot undo this.</strong> To keep everything and only hide it, use the archive.
      </p>
      <Field label={`Type "${name}" to confirm`} name="confirm" error={error} required />
      <div class="actions">
        <button type="submit" class="button button-danger">
          Delete {kind}
        </button>
        <a href={back}>Cancel</a>
      </div>
    </form>
  </>
);

export const WRONG_NAME = 'This is not the same name.';
