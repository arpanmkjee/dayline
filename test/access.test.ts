import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { addHomeProject, addOffer, listOffers } from '../src/home/repository';
import { listTeam } from '../src/team/repository';
import { listTestimonials, saveTestimonial } from '../src/testimonials/repository';
import { saveType } from '../src/types/repository';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  count,
  fillProject,
  type ProjectItems,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

/**
 * Who can use each route. A new route fails the first test below until it is
 * added here, so nobody can forget to decide who may use it.
 */
const ROUTES: Record<string, 'everyone' | 'signed in' | 'agency' | 'owner'> = {
  'GET /': 'everyone',
  'GET /dayline': 'everyone',
  'GET /sample': 'everyone',
  // The owner also sees the pictures that are not on the page yet. See home.test.ts.
  'GET /home/pictures/:pictureId': 'everyone',
  'GET /sign-in': 'everyone',
  'POST /sign-in': 'everyone',
  'GET /sign-in/code': 'everyone',
  'POST /sign-in/code': 'everyone',
  'POST /sign-out': 'everyone',
  // The secret in the address is the access. See share.test.ts.
  'GET /p/:token': 'everyone',
  'GET /p/:token/updates/:updateId': 'everyone',
  'GET /p/:token/images/:imageId': 'everyone',
  'GET /p/:token/videos/:provider/:videoId': 'everyone',
  // The secret opens the email settings of one person. See links.test.ts.
  'GET /emails/:token': 'everyone',
  'POST /emails/:token': 'everyone',
  'GET /settings': 'signed in',
  'POST /settings': 'signed in',
  'GET /projects/:id/approvals/:approvalId': 'signed in',
  'POST /projects/:id/approvals/:approvalId/approve': 'signed in',
  'POST /projects/:id/approvals': 'agency',
  'POST /projects/:id/approvals/:approvalId/remove': 'agency',
  'GET /approvals': 'owner',
  'POST /projects/:id/updates/draft': 'agency',
  'POST /projects/:id/link': 'owner',
  'GET /projects/:id/problems': 'signed in',
  'POST /projects/:id/problems': 'signed in',
  'GET /projects/:id/problems/:problemId': 'signed in',
  'POST /projects/:id/problems/:problemId/comments': 'signed in',
  'POST /projects/:id/problems/:problemId/reopen': 'signed in',
  'POST /projects/:id/problems/:problemId/state': 'agency',
  'GET /projects/:id/testimonial': 'signed in',
  'POST /projects/:id/testimonial': 'signed in',
  'POST /projects/:id/testimonial/short': 'signed in',
  'GET /home': 'owner',
  'GET /home/preview': 'owner',
  'POST /home': 'owner',
  'POST /home/about': 'owner',
  'POST /home/contact': 'owner',
  'POST /home/testimonials': 'owner',
  'POST /home/services': 'owner',
  'POST /home/experience': 'owner',
  'POST /home/projects': 'owner',
  'POST /home/projects/:homeProjectId': 'owner',
  'POST /home/projects/:homeProjectId/remove': 'owner',
  'POST /home/projects/:homeProjectId/picture': 'owner',
  'POST /home/photo': 'owner',
  'POST /home/photo/remove': 'owner',
  'POST /home/offers': 'owner',
  'POST /home/offers/:offerId': 'owner',
  'POST /home/offers/:offerId/remove': 'owner',
  'GET /testimonials': 'owner',
  'GET /testimonials/:testimonialId/picture': 'owner',
  'POST /testimonials/:testimonialId/short': 'owner',
  'POST /testimonials/:testimonialId/remove': 'owner',
  'GET /projects': 'signed in',
  'GET /projects/:id': 'signed in',
  'GET /projects/:id/updates/:updateId': 'signed in',
  'POST /projects/:id/updates/:updateId/comments': 'signed in',
  'GET /projects/new': 'owner',
  'POST /projects/:id/type': 'owner',
  'POST /project-types/:typeId/remove': 'owner',
  'POST /projects': 'owner',
  'GET /projects/:id/edit': 'owner',
  'POST /projects/:id/edit': 'owner',
  'GET /projects/:id/updates/new': 'agency',
  'POST /projects/:id/updates': 'agency',
  'GET /projects/:id/updates/:updateId/edit': 'agency',
  'POST /projects/:id/updates/:updateId/edit': 'agency',
  'POST /projects/:id/updates/:updateId/delete': 'agency',
  'POST /projects/:id/features': 'agency',
  'POST /projects/:id/features/status': 'agency',
  'POST /projects/:id/phases': 'agency',
  'POST /projects/:id/phases/:phaseId': 'agency',
  'POST /projects/:id/phases/:phaseId/hidden': 'agency',
  'POST /projects/:id/phases/:phaseId/remove': 'agency',
  'POST /projects/:id/dates': 'agency',
  'POST /projects/:id/dates/:dateId/remove': 'agency',
  'POST /projects/:id/dates/:dateId/status': 'agency',
  'POST /projects/:id/dates/:dateId/move': 'agency',
  'POST /projects/:id/finished': 'owner',
  'POST /projects/:id/archived': 'owner',
  'GET /projects/:id/delete': 'owner',
  'POST /projects/:id/delete': 'owner',
  'POST /projects/:id/images': 'signed in',
  'GET /projects/:id/images/:imageId': 'signed in',
  'POST /projects/:id/preview': 'signed in',
  'GET /videos/:provider/:videoId': 'signed in',
  'GET /projects/:id/files/:fileId': 'signed in',
  'GET /projects/:id/files/:fileId/view': 'signed in',
  'POST /projects/:id/files': 'agency',
  'POST /projects/:id/files/:fileId/remove': 'agency',
  'POST /projects/:id/payments': 'owner',
  'POST /projects/:id/payments/:paymentId/status': 'owner',
  'POST /projects/:id/payments/:paymentId/asked': 'owner',
  'POST /projects/:id/payments/:paymentId/remove': 'owner',
  // A team member cannot open it: see test/invoices.test.ts.
  'GET /projects/:id/payments/:paymentId/invoice': 'signed in',
  'POST /projects/:id/payments/:paymentId/invoice': 'owner',
  'POST /projects/:id/payments/:paymentId/invoice/file': 'owner',
  'POST /projects/:id/payments/:paymentId/invoice/remove': 'owner',
  'POST /projects/:id/requests': 'agency',
  'POST /projects/:id/requests/:requestId/received': 'agency',
  'POST /projects/:id/requests/:requestId/remove': 'agency',
  'POST /projects/:id/links': 'agency',
  'POST /projects/:id/links/:linkId/remove': 'agency',
  'POST /projects/:id/team': 'owner',
  'GET /team': 'owner',
  'POST /team': 'owner',
  'POST /team/:id/invite': 'owner',
  'POST /team/:id/remove': 'owner',
  'GET /customers': 'owner',
  'POST /customers': 'owner',
  'POST /customers/:id/people': 'owner',
  'POST /customers/:id/rename': 'owner',
  'POST /customers/:id/archived': 'owner',
  'GET /customers/:id/delete': 'owner',
  'POST /customers/:id/delete': 'owner',
  'POST /customers/:id/people/:personId/remove': 'owner',
  'POST /customers/:id/people/:personId/invite': 'owner',
};

/** What the forms with a kind accept. The others ignore it. */
const KINDS: Record<string, string> = { dates: 'commitment', payments: 'part' };

const TABLES = [
  'customers',
  'users',
  'projects',
  'memberships',
  'updates',
  'comments',
  'phases',
  'features',
  'milestones',
  'payments',
  'invoices',
  'links',
  'files',
  'requests',
  'settings',
  'images',
  'team_members',
  'project_team',
  'approvals',
  'approval_records',
  'personal_links',
  'problems',
  'problem_messages',
  'testimonials',
  'project_types',
  'home_page',
  'home_projects',
  'offers',
];

/** Routes with an item of a project, such as an update, in the address. */
const ITEM_ROUTES = Object.keys(ROUTES).filter(
  (route) =>
    !route.includes('/p/:token') &&
    /:(updateId|dateId|linkId|fileId|requestId|imageId|approvalId|problemId|paymentId|phaseId)/.test(
      route,
    ) &&
    // This one only leads to the project page, and shows nothing of the update.
    route !== 'GET /projects/:id/updates/:updateId' &&
    route !== 'GET /projects/:id/approvals/:approvalId' &&
    route !== 'GET /projects/:id/problems/:problemId',
);

const routesFor = (access: string) =>
  Object.keys(ROUTES).filter((route) => ROUTES[route] === access);

const ADMIN_ROUTES = [...routesFor('agency'), ...routesFor('owner')];

describe('access rules', () => {
  let fern: string;
  let harbor: string;
  let shop: string;
  let booking: string;
  let own: ProjectItems;
  let others: ProjectItems;
  let lina: Browser;
  let testimonial: string;
  let homeProject: string;
  let offer: string;
  /** The id of a team member, and their browser. They are only on the first project. */
  let sam: string;
  let member: Browser;

  beforeEach(async () => {
    catchEmails();
    fern = await addCustomer('Fern & Fold', 'lina@fernfold.test');
    harbor = await addCustomer('Harbor Clinic', 'omar@harborclinic.test');
    shop = await addProject('Online shop relaunch', fern);
    booking = await addProject('Appointment booking', harbor);
    own = await fillProject(shop);
    others = await fillProject(booking);
    lina = await signInPerson('lina@fernfold.test');
    const user = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind('lina@fernfold.test')
      .first<string>('id');
    const words = { words: 'Good and fast work', permission: 'full' } as const;
    await saveTestimonial(env.DB, shop, user as string, words);
    testimonial = (await listTestimonials(env.DB))[0]?.id as string;
    const work = { title: 'A shop', text: '', year: '', isShown: true };
    const input = { ...work, isFirst: false, showClient: false };
    homeProject = (await addHomeProject(env.DB, null, input)) as string;
    const offerInput = { name: 'A check', included: ['A test'], dayCount: 5, price: '' };
    await addOffer(env.DB, { ...offerInput, typeId: 'fixed', isShown: true });
    offer = (await listOffers(env.DB))[0]?.id as string;
    member = await signInMember('sam@northlight.test', shop);
    sam = (await listTeam(env))[0]?.id as string;
    await saveType(env.DB, 'Care plan', {
      dayCount: 30,
      emailText: false,
      remindAfter: 3,
      showHours: false,
      agreedHours: null,
      hoursMonthly: false,
      showProblems: false,
    });
  });

  /** Sends a request that would work for the agency, with Lina's own ids. */
  const send = async (browser: Browser, route: string, project = shop, items = own) => {
    const [method, pattern = ''] = route.split(' ');
    const person = await env.DB.prepare(
      'SELECT user_id AS id FROM memberships WHERE customer_id = ?',
    )
      .bind(fern)
      .first<{ id: string }>();
    const type = await env.DB.prepare('SELECT id FROM project_types').first<{ id: string }>();
    const path = pattern
      .replace(':typeId', type?.id ?? '')
      .replace(':personId', person?.id ?? '')
      .replace(':updateId', items.updateId)
      .replace(':dateId', items.dateId)
      .replace(':phaseId', items.phaseId)
      .replace(':linkId', items.linkId)
      .replace(':fileId', items.fileId)
      .replace(':requestId', items.requestId)
      .replace(':imageId', items.imageId)
      .replace(':paymentId', items.paymentId)
      .replace(':approvalId', items.approvalId)
      .replace(':problemId', items.problemId)
      .replace(':testimonialId', testimonial)
      .replace(':homeProjectId', homeProject)
      .replace(':offerId', offer)
      .replace(
        ':id',
        pattern.startsWith('/customers') ? fern : pattern.startsWith('/team') ? sam : project,
      );
    if (method === 'GET') return browser.get(path);
    if (/^POST \/home.*\/(photo|picture)$/.test(route)) {
      return browser.upload(path, 'a.gif', 'GIF89a');
    }
    if (route === 'POST /projects/:id/images') return browser.upload(path, 'a.gif', 'GIF89a');
    if (route.endsWith('/invoice/file')) return browser.upload(path, 'Changed.pdf', '%PDF');
    if (route === 'POST /projects/:id/files') return browser.upload(path, 'Changed.pdf', 'Changed');
    return browser.post(path, [
      ['status', pattern.includes('/dates') ? 'done' : 'paid'],
      ['confirm', pattern.startsWith('/customers') ? 'Fern & Fold' : 'Online shop relaunch'],
      ['name', 'Changed'],
      ['text', 'Changed'],
      ['included', 'Changed'],
      ['type', 'fixed'],
      ['contact', 'changed@example.com'],
      ['name-0', 'Changed'],
      ['year-0', '2027'],
      ['summary', 'Changed'],
      ['start', '2027-01-01'],
      ['days', '5'],
      ['remind', '3'],
      ['received', 'yes'],
      ['company', 'Changed'],
      ['person', 'Changed'],
      ['email', 'changed@example.com'],
      ['customer', ''],
      ['title', 'Changed'],
      ['typeName', 'Changed'],
      ['label', 'Changed'],
      ['body', 'Changed'],
      ['action', 'publish'],
      ['comment', 'Changed'],
      ['problem', 'Changed'],
      ['state', 'fixed'],
      ['note', 'Changed'],
      ['short', 'Good work'],
      ['kind', KINDS[pattern.split('/').at(-1) ?? ''] ?? 'demo'],
      ['date', '2027-01-20'],
      ['url', 'https://example.com/changed'],
      [`status-${items.featureId}`, 'done'],
    ]);
  };

  const snapshot = async () =>
    JSON.stringify(
      (await env.DB.batch(TABLES.map((table) => env.DB.prepare(`SELECT * FROM ${table}`)))).map(
        ({ results }) => results,
      ),
    );

  it('are decided for every route', () => {
    const registered = app.routes
      .filter(({ method }) => method !== 'ALL')
      .map(({ method, path }) => `${method} ${path.replace(/\{.*?\}(?=\/|$)/g, '')}`);
    expect([...new Set(registered)].sort()).toEqual(Object.keys(ROUTES).sort());
  });

  it.each([...routesFor('signed in'), ...ADMIN_ROUTES])(
    'send a signed-out person to sign in: %s',
    async (route) => {
      const before = await snapshot();
      const response = await send(new Browser(), route);
      expect(response.status).toBe(303);
      expect(response.headers.get('Location')).toBe('/sign-in');
      expect(await snapshot()).toBe(before);
    },
  );

  it.each(ADMIN_ROUTES)('stop a customer: %s', async (route) => {
    const before = await snapshot();
    expect((await send(lina, route)).status).toBe(404);
    expect(await snapshot()).toBe(before);
  });

  it.each(ADMIN_ROUTES)('let the owner through: %s', async (route) => {
    expect((await send(await signInOwner(), route)).status).toBeLessThan(400);
  });

  it.each(routesFor('owner'))('stop a team member: %s', async (route) => {
    const before = await snapshot();
    expect((await send(member, route)).status).toBe(404);
    expect(await snapshot()).toBe(before);
  });

  it.each(routesFor('agency'))('let a team member through on their project: %s', async (route) => {
    expect((await send(member, route)).status).toBeLessThan(400);
  });

  it.each(
    [...routesFor('signed in'), ...routesFor('agency')].filter((route) => route.includes('/:id')),
  )('stop a team member on another project: %s', async (route) => {
    const before = await snapshot();
    expect((await send(member, route, booking, others)).status).toBe(404);
    expect(await snapshot()).toBe(before);
  });

  it('show a customer only the projects of their company', async () => {
    const list = await (await lina.get('/projects')).text();
    expect(list).toContain('Online shop relaunch');
    expect(list).not.toContain('Appointment booking');
    expect(list).not.toContain(booking);
    expect((await lina.get(`/projects/${shop}`)).status).toBe(200);
  });

  it('answer the same for a hidden project and a missing one', async () => {
    const hidden = await lina.get(`/projects/${booking}`);
    const missing = await lina.get(`/projects/${crypto.randomUUID()}`);
    expect([hidden.status, missing.status]).toEqual([404, 404]);
    expect(await hidden.text()).toBe(await missing.text());
  });

  it('let a customer comment on their own project, and nowhere else', async () => {
    const route = 'POST /projects/:id/updates/:updateId/comments';
    expect((await send(lina, route)).status).toBe(303);
    const before = await snapshot();
    expect((await send(lina, route, booking, others)).status).toBe(404);
    // Their own project in the address must not open an update of another one.
    expect((await send(lina, route, shop, others)).status).toBe(404);
    expect(await snapshot()).toBe(before);
  });

  it.each(ITEM_ROUTES)('keep items inside their project: %s', async (route) => {
    const owner = await signInOwner();
    const before = await snapshot();
    expect((await send(owner, route, shop, others)).status).toBe(404);
    expect(await snapshot()).toBe(before);
  });

  it('open a project to every member of its company, and to nobody else', async () => {
    const owner = await signInOwner();
    await owner.post(`/customers/${fern}/people`, {
      person: 'Jonas Weber',
      email: 'jonas@fernfold.test',
    });
    const jonas = await signInPerson('jonas@fernfold.test');
    const omar = await signInPerson('omar@harborclinic.test');
    expect((await jonas.get(`/projects/${shop}`)).status).toBe(200);
    expect((await omar.get(`/projects/${shop}`)).status).toBe(404);
  });

  it('show a member of two companies the projects of both, with the company', async () => {
    const owner = await signInOwner();
    await owner.post(`/customers/${harbor}/people`, {
      person: 'Lina',
      email: 'lina@fernfold.test',
    });
    const list = await (await lina.get('/projects')).text();
    for (const text of ['Online shop relaunch', 'Appointment booking', 'Harbor Clinic']) {
      expect(list).toContain(text);
    }
    expect(
      (await send(lina, 'POST /projects/:id/updates/:updateId/comments', booking, others)).status,
    ).toBe(303);
    const page = await (await lina.get(`/projects/${booking}`)).text();
    expect(page).toContain('<strong>Contact at Fern &amp; Fold</strong> <bdi>Harbor Clinic</bdi>');

    // Leaving one company keeps the other one, and the session.
    const { id } = (await env.DB.prepare("SELECT id FROM users WHERE email LIKE 'lina%'").first<{
      id: string;
    }>()) as { id: string };
    await owner.post(`/customers/${harbor}/people/${id}/remove`);
    expect((await lina.get(`/projects/${booking}`)).status).toBe(404);
    expect((await lina.get(`/projects/${shop}`)).status).toBe(200);
  });

  it('do not show a customer the pages of the agency', async () => {
    for (const path of ['/projects', `/projects/${shop}`]) {
      const page = await (await lina.get(path)).text();
      expect(page).not.toContain('/edit"');
      expect(page).not.toContain('/customers');
    }
  });

  it('show the agency every project, with its companies', async () => {
    const list = await (await (await signInOwner()).get('/projects')).text();
    for (const text of ['Online shop relaunch', 'Appointment booking', 'Fern &amp; Fold']) {
      expect(list).toContain(text);
    }
  });

  const move = async (owner: Browser, project: string, customer: string) =>
    owner.post(`/projects/${project}/edit`, {
      name: 'Moved',
      summary: 'Moved',
      start: '2027-01-06',
      days: '21',
      remind: '3',
      customer,
    });

  it('take effect at once when the project gets another customer', async () => {
    const owner = await signInOwner();
    expect((await move(owner, shop, '')).status).toBe(303);
    expect((await lina.get(`/projects/${shop}`)).status).toBe(404);
    await move(owner, booking, fern);
    expect((await lina.get(`/projects/${booking}`)).status).toBe(200);
  });

  it('never show the comments of one company to another one', async () => {
    const owner = await signInOwner();
    await send(lina, 'POST /projects/:id/updates/:updateId/comments');
    for (const step of ['directly', 'after a time without a customer']) {
      const response = await move(owner, shop, harbor);
      expect(response.status, step).toBe(422);
      expect(await response.text()).toContain('Another customer wrote comments on this project.');
      expect((await move(owner, shop, '')).status).toBe(303);
    }
    expect((await move(owner, shop, fern)).status).toBe(303);
  });

  it('sign a removed person out at once', async () => {
    const owner = await signInOwner();
    await send(owner, 'POST /customers/:id/people/:personId/remove');
    expect((await lina.get('/projects')).headers.get('Location')).toBe('/sign-in');
    // The owner and the team member stay signed in.
    expect(await count('sessions')).toBe(2);
  });

  it('give nothing to a person without a company', async () => {
    await env.DB.prepare('DELETE FROM memberships').run();
    expect((await lina.get('/projects')).headers.get('Location')).toBe('/sign-in');
  });
});
