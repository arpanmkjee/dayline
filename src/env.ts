import type { Language } from './i18n';
import type { Project } from './projects/repository';

export interface Bindings {
  DB: D1Database;
  /** The contents of uploaded files. */
  FILES: KVNamespace;
  AGENCY_NAME: string;
  OWNER_NAME: string;
  /** The one person who sees all projects, customers and payments. */
  OWNER_EMAIL: string;
  /** IANA name, such as "Europe/Berlin". It decides when a new day starts. */
  TIME_ZONE: string;
  /** "resend" sends emails. "log" prints them, for local work only. */
  EMAIL_MODE: string;
  EMAIL_FROM: string;
  /**
   * The address that turns answers by email into comments, such as
   * reply@updates.example.com. When it is empty, answers go to the owner.
   */
  REPLY_ADDRESS: string;
  /** "on" shows the page about Dayline and the sample project to everyone. */
  PUBLIC_PAGES: string;
  AUTH_SECRET: string;
  RESEND_API_KEY?: string;
  /** Reads the repositories of the projects. Only private ones need it. */
  GITHUB_TOKEN?: string;
  /** Reads the phases of the projects that name a project in Linear, and sends the reported problems there. */
  LINEAR_API_KEY?: string;
  /** Writes the drafts. Without it, a draft is a plain list. */
  AI?: Ai;
}

interface Person {
  userId: string;
  name: string;
  /** The pages of the agency are always in English. */
  language: Language;
}

/**
 * The signed-in person. A customer is a member of one company or more. In the
 * agency, the owner sees everything, and team members only their projects.
 */
export type Viewer =
  | (Person & { role: 'agency'; isOwner: boolean })
  | (Person & { role: 'customer'; companies: string[] });

export interface AppEnv {
  Bindings: Bindings;
  Variables: {
    /** Set by `requireViewer`. */
    viewer: Viewer;
    /** Set by `withProject`, only when the viewer can see the project. */
    project: Project;
  };
}
