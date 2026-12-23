import type { ProjectWithCustomers } from './projects/repository';

export interface Bindings {
  DB: D1Database;
  AGENCY_NAME: string;
  OWNER_NAME: string;
  /** The one person who has agency access. */
  OWNER_EMAIL: string;
  /** IANA name, such as "Europe/Berlin". It decides when a new day starts. */
  TIME_ZONE: string;
  /** "resend" sends emails. "log" prints them, for local work only. */
  EMAIL_MODE: string;
  EMAIL_FROM: string;
  AUTH_SECRET: string;
  RESEND_API_KEY?: string;
}

interface Person {
  userId: string;
  name: string;
}

/** The signed-in person. Customers always carry the company that limits what they see. */
export type Viewer =
  | (Person & { role: 'agency' })
  | (Person & { role: 'customer'; customerId: string; customerName: string });

export interface AppEnv {
  Bindings: Bindings;
  Variables: {
    /** Set by `requireViewer`. */
    viewer: Viewer;
    /** Set by `withProject`, only when the viewer can see the project. */
    project: ProjectWithCustomers;
  };
}
