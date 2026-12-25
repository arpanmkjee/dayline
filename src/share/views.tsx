import type { Project } from '../projects/repository';
import { sharePath } from './link';

interface PanelProps {
  project: Project;
  origin: string;
  /** Only the owner can change the link. A team member can copy it. */
  isOwner: boolean;
}

/** For the agency: the public link of the project, and its switch. */
export const PublicLink = ({ project, origin, isOwner }: PanelProps) => {
  const { id, shareToken } = project;
  const button = (value: 'on' | 'off' | 'new', label: string) => (
    <button type="submit" name="status" value={value} class="button button-light">
      {label}
    </button>
  );
  return (
    <section class="card stack-small" aria-labelledby="public-link">
      <div class="row">
        <h2 id="public-link">Public link</h2>
        <span class="pill">{shareToken ? 'On' : 'Off'}</span>
      </div>
      {shareToken ? (
        <>
          <p class="small">
            Anyone with this link can read the project without signing in. To comment, open
            documents or pay, your customer signs in.
          </p>
          <div class="share-link">
            <input
              class="input"
              aria-label="Public link"
              value={`${origin}${sharePath(shareToken)}`}
              readonly
            />
            <button type="button" class="button" data-copy="" hidden>
              Copy link
            </button>
          </div>
          <p class="small" aria-live="polite" data-copied />
          <script type="module" src="/copy.js" />
        </>
      ) : (
        <p class="small">Only people who sign in can read this project.</p>
      )}
      {isOwner &&
        (shareToken ? (
          <details>
            <summary>Change the public link</summary>
            <form method="post" action={`/projects/${id}/link`} class="stack-small">
              <p class="small">The link that you sent before stops working at once.</p>
              <div class="actions">
                {button('new', 'Make a new link')}
                {button('off', 'Turn off')}
              </div>
            </form>
          </details>
        ) : (
          <form method="post" action={`/projects/${id}/link`}>
            {button('on', 'Turn on the public link')}
          </form>
        ))}
    </section>
  );
};
