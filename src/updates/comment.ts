import type { Bindings, Viewer } from '../env';
import type { Project } from '../projects/repository';
import { announceComment } from './notices';
import { addComment } from './repository';

interface NewComment {
  updateId: string;
  body: string;
  /** The id of the email it came from, if any. */
  emailId?: string;
}

/**
 * Adds a comment from this person, whatever way it came. Returns null when the
 * project has no such published update. The caller runs `announce` after the
 * comment is complete, and must have checked that the person can see the project.
 */
export async function postComment(
  env: Bindings,
  viewer: Viewer,
  project: Project,
  { updateId, body, emailId }: NewComment,
) {
  const comment = {
    authorRole: viewer.role,
    authorName: viewer.name,
    authorCompany: viewer.role === 'agency' ? env.AGENCY_NAME : (project.customer?.name ?? ''),
    body,
  };
  const added = await addComment(env.DB, project.id, updateId, comment, emailId);
  if (!added) return null;
  return {
    id: added.id,
    /** An email that fails must not stop the comment. */
    announce: (origin: string) =>
      announceComment(
        env,
        { origin, project, update: { id: updateId, title: added.updateTitle } },
        { id: added.id, ...comment },
      ).catch((cause) => console.error('The email about a comment was not sent.', cause)),
  };
}
