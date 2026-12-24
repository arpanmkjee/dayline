import type { Project } from '../projects/repository';

export const sharePath = (token: string) => `/p/${token}`;

/**
 * The address of a project, or of one of its updates, for a customer. With the
 * public link they read at once. Without it, they sign in first.
 */
export function customerLink(origin: string, project: Project, updateId?: string): string {
  const path = project.shareToken ? sharePath(project.shareToken) : `/projects/${project.id}`;
  return `${origin}${path}${updateId ? `/updates/${updateId}` : ''}`;
}

/** For the end of an email that contains the public link. */
export const linkWarning = ({ shareToken }: Project) =>
  shareToken ? ' Anyone who has the link in this email can read the project.' : '';
