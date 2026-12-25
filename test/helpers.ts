import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { vi } from 'vitest';
import { app } from '../src/app';
import { addApproval } from '../src/approvals/repository';
import { createSession } from '../src/auth/sessions';
import { createCustomer } from '../src/customers/repository';
import type { Bindings } from '../src/env';
import { addFile } from '../src/files/repository';
import { saveInvoiceFile } from '../src/invoices/repository';
import {
  addFeature,
  addLink,
  addMilestone,
  addPayment,
  addPhase,
  readPlan,
} from '../src/plan/repository';
import { addProblem } from '../src/problems/repository';
import { createProject } from '../src/projects/repository';
import { addRequest, listRequests } from '../src/requests/repository';
import { addTeamMember, listTeam, setProjectTeam } from '../src/team/repository';
import { createUpdate } from '../src/updates/repository';

export const ORIGIN = 'https://dayline.example';

/** A small browser: it keeps cookies and sends forms like a real one. */
export class Browser {
  readonly cookies = new Map<string, string>();

  constructor(private readonly overrides: Partial<Bindings> = {}) {}

  async request(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('Cookie', [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '));
    const context = createExecutionContext();
    const response = await app.fetch(
      new Request(ORIGIN + path, { redirect: 'manual', ...init, headers }),
      { ...env, ...this.overrides },
      context,
    );
    await waitOnExecutionContext(context);
    for (const line of response.headers.getSetCookie()) {
      const [pair = ''] = line.split(';');
      const [name = '', value = ''] = pair.split('=');
      if (line.includes('Max-Age=0')) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return response;
  }

  get(path: string) {
    return this.request(path);
  }

  /** Sends a file like the upload script does. */
  upload(path: string, name: string, contents: string, headers: Record<string, string> = {}) {
    const body = new TextEncoder().encode(contents);
    return this.request(path, {
      method: 'POST',
      headers: {
        Origin: ORIGIN,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(body.byteLength),
        'X-File-Name': encodeURIComponent(name),
        ...headers,
      },
      body,
    });
  }

  post(path: string, fields: Record<string, string> | [string, string][] = {}) {
    return this.request(path, {
      method: 'POST',
      headers: { Origin: ORIGIN },
      body: new URLSearchParams(fields),
    });
  }
}

/** Catches emails instead of sending them. */
export function catchEmails() {
  const emails: {
    from: string;
    to: string;
    reply_to?: string;
    subject: string;
    text: string;
  }[] = [];
  const keys: (string | null)[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    if (String(url) !== 'https://api.resend.com/emails/batch') throw new Error(`Wrong URL ${url}`);
    emails.push(...JSON.parse(String(init?.body)));
    keys.push(new Headers(init?.headers).get('Idempotency-Key'));
    return new Response('{}');
  });
  return {
    emails,
    keys,
    lastCode: () => emails.at(-1)?.text.match(/\d{6}/)?.[0] ?? 'no email',
  };
}

async function browserFor(userId: string): Promise<Browser> {
  const browser = new Browser();
  browser.cookies.set('__Host-dayline_session', await createSession(env.DB, userId));
  return browser;
}

export async function signInOwner(): Promise<Browser> {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO users (id, role, name, email, created_at)
     VALUES (?, 'agency', 'Maya Rao', ?, 0)`,
  )
    .bind(id, env.OWNER_EMAIL)
    .run();
  return browserFor(id);
}

/** Adds a team member to these projects, and signs them in. */
export async function signInMember(email: string, ...projects: string[]): Promise<Browser> {
  await addTeamMember(env, { name: 'Sam Lee', email });
  const browser = await signInPerson(email);
  const [member] = (await listTeam(env)).filter((person) => person.email === email);
  for (const project of projects) await setProjectTeam(env.DB, project, [member?.id as string]);
  return browser;
}

export async function signInPerson(email: string): Promise<Browser> {
  const user = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  if (!user) throw new Error(`There is no user ${email}.`);
  return browserFor(user.id);
}

export async function addCustomer(company: string, email: string): Promise<string> {
  await createCustomer(env.DB, company, { name: `Contact at ${company}`, email });
  const row = await env.DB.prepare('SELECT id FROM customers WHERE name = ?')
    .bind(company)
    .first<{ id: string }>();
  return row?.id as string;
}

export const addProject = (name: string, customerId: string | null = null) =>
  createProject(
    env.DB,
    {
      name,
      summary: `Summary of ${name}`,
      startDate: '2027-01-06',
      dayCount: 21,
      emailText: false,
      remindAfter: 3,
      repository: null,
      linearProject: null,
      showHours: false,
      agreedHours: null,
      hoursMonthly: false,
      showProblems: false,
    },
    customerId,
  );

export const count = async (table: string) =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())?.n;

const streamOf = (text: string) => new Response(text).body as ReadableStream;

/** Adds a picture to an update, and returns its id. */
export async function addPicture(projectId: string, updateId: string): Promise<string> {
  const id = crypto.randomUUID();
  await env.FILES.put(id, 'GIF89a');
  await env.DB.prepare(
    `INSERT INTO images (id, project_id, update_id, name, type, created_at)
     VALUES (?, ?, ?, 'Search.gif', 'image/gif', 0)`,
  )
    .bind(id, projectId, updateId)
    .run();
  return id;
}

/** Turns the reports on, and adds one from the agency, so that the project can still move. */
export async function reportProblem(projectId: string) {
  await env.DB.prepare('UPDATE projects SET show_problems = 1 WHERE id = ?').bind(projectId).run();
  const user = await env.DB.prepare('SELECT id FROM users LIMIT 1').first<{ id: string }>();
  const report = {
    authorRole: 'agency',
    authorName: 'Maya Rao',
    authorCompany: 'Northlight Studio',
    userId: user?.id as string,
    body: 'The cart is empty after a reload',
  } as const;
  return addProblem(env.DB, projectId, report, '2027-01-15');
}

/** Adds one of everything to a project, and returns the ids. */
export async function fillProject(projectId: string) {
  await addPhase(env.DB, projectId, { title: 'Build', endsOn: '2027-01-22' });
  await addFeature(env.DB, projectId, {
    title: 'Checkout',
    status: 'planned',
    phaseId: null,
  });
  await addMilestone(env.DB, projectId, {
    title: 'First demo',
    kind: 'commitment',
    date: '2027-01-12',
  });
  await addLink(env.DB, projectId, {
    title: 'Shop demo',
    kind: 'demo',
    url: 'https://example.com/',
  });
  await addFile(env, projectId, { name: 'Scope.pdf', size: 4 }, streamOf('%PDF'));
  await addRequest(env.DB, projectId, { title: 'Final logo', neededBy: null });
  await addPayment(env.DB, projectId, {
    kind: 'full',
    label: 'Whole project',
    amount: '$4,800',
    url: 'https://pay.example/items',
  });
  const { phases, features, milestones, links, files, payments } = await readPlan(
    env.DB,
    projectId,
  );
  const paymentId = payments[0]?.id as string;
  const invoice = { number: '2027-014', fileName: 'Invoice.pdf' };
  await saveInvoiceFile(env, projectId, paymentId, invoice, streamOf('%PDF'));
  const updateId = await createUpdate(
    env.DB,
    projectId,
    { title: 'Search is ready', body: 'It finds every product.' },
    '2027-01-15',
    'Maya Rao',
  );
  return {
    updateId,
    imageId: await addPicture(projectId, updateId),
    phaseId: phases[0]?.id as string,
    featureId: features[0]?.id as string,
    dateId: milestones[0]?.id as string,
    linkId: links[0]?.id as string,
    fileId: files[0]?.id as string,
    paymentId,
    approvalId: await addApproval(env.DB, projectId, { title: 'Second demo', details: '' }),
    problemId: (await reportProblem(projectId)).id,
    requestId: (await listRequests(env.DB, projectId))[0]?.id as string,
  };
}

export type ProjectItems = Awaited<ReturnType<typeof fillProject>>;
