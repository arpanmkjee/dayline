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
  /** "on" shows the page about Dayline and the sample project to everyone. */
  PUBLIC_PAGES: string;
  AUTH_SECRET: string;
  RESEND_API_KEY?: string;
}

interface Person {
  userId: string;
  name: string;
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
