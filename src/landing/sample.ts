import type { Approval } from '../approvals/repository';
import type { Plan } from '../plan/repository';
import { dateOfDay } from '../projects/days';
import type { Project } from '../projects/repository';
import type { Request } from '../requests/repository';
import type { Comment, Update } from '../updates/repository';

const TODAY = 14;

interface Sample {
  agencyName: string;
  project: Project;
  plan: Plan;
  requests: Request[];
  approvals: Approval[];
  people: string[];
  updates: Update[];
}

const lina = { authorRole: 'customer', authorName: 'Lina Haddad', authorCompany: 'Fern & Fold' };
const maya = { authorRole: 'agency', authorName: 'Maya Rao', authorCompany: 'Northlight Studio' };

const done = { status: 'done', movedFrom: null, wasLate: 0 } as const;
const planned = { status: 'planned', movedFrom: null, wasLate: 0 } as const;

/**
 * The project that everyone can see. It is always on day 14 of 21. It lives in
 * the code and never in the database, so a public page cannot show real data.
 */
export function sampleProject(today: string): Sample {
  const startDate = dateOfDay(today, 2 - TODAY);
  const on = (day: number) => dateOfDay(startDate, day);
  const comment = (author: typeof lina, body: string) =>
    ({ ...author, body, images: [] }) as Comment;
  return {
    agencyName: maya.authorCompany,
    project: {
      id: 'sample',
      name: 'Online shop relaunch',
      summary: 'A faster shop with a simple checkout, ready for the spring collection.',
      startDate,
      dayCount: 21,
      finishedOn: null,
      archivedOn: null,
      emailText: false,
      remindAfter: 0,
      repository: null,
      linearProject: null,
      sourceReadAt: null,
      showHours: false,
      agreedHours: null,
      hoursMonthly: false,
      showProblems: false,
      shareToken: null,
      customer: { id: 'sample', name: lina.authorCompany },
    },
    plan: {
      phases: [],
      features: [
        { id: 'pages', title: 'Product pages', status: 'done', phaseId: null },
        { id: 'search', title: 'Search and filters', status: 'done', phaseId: null },
        { id: 'checkout', title: 'Checkout', status: 'in_progress', phaseId: null },
        { id: 'emails', title: 'Order emails', status: 'in_progress', phaseId: null },
        { id: 'notes', title: 'Gift notes', status: 'planned', phaseId: null },
      ],
      milestones: [
        { id: 'scope', title: 'Scope agreed', kind: 'key_date', date: on(1), ...done },
        { id: 'demo', title: 'First demo', kind: 'commitment', date: on(7), ...done },
        {
          id: 'test',
          title: 'Checkout ready to test',
          kind: 'commitment',
          date: on(16),
          ...planned,
        },
        { id: 'launch', title: 'Launch', kind: 'commitment', date: on(21), ...planned },
      ],
      links: [
        { id: 'shop', title: 'Shop demo', kind: 'demo', url: 'https://example.com/' },
        { id: 'agreed', title: 'Agreed scope', kind: 'document', url: 'https://example.com/' },
        { id: 'brand', title: 'Brand guide', kind: 'document', url: 'https://example.com/' },
      ],
      payments: [
        {
          id: 'first',
          kind: 'part',
          label: 'First half',
          amount: '$2,400',
          url: 'https://example.com/',
          status: 'paid',
          invoice: { number: '2027-014', url: 'https://example.com/' },
          asked: 0,
        },
        {
          id: 'second',
          kind: 'part',
          label: 'Second half',
          amount: '$2,400',
          url: 'https://example.com/',
          status: 'due',
          invoice: { number: '2027-021', url: 'https://example.com/' },
          asked: 0,
        },
      ],
      files: [],
    },
    people: [maya.authorName],
    approvals: [
      {
        id: 'gift',
        title: 'Add gift notes to the shop',
        details:
          'Customers can write a short note at the checkout. The launch date stays the same.',
        approved: { on: today, by: lina.authorName, company: lina.authorCompany },
      },
    ],
    requests: [{ id: 'logo', title: 'Final logo', neededBy: on(16), receivedOn: null }],
    updates: [
      {
        id: 'checkout',
        title: 'Checkout works from cart to receipt',
        body: 'You can now place a test order from start to finish. Card payments and the receipt page both work.\n\n**What comes next**\n- Finish the order emails\n- Check the shop on older phones',
        authorName: maya.authorName,
        hours: null,
        publishedOn: today,
        images: [],
        comments: [
          comment(lina, 'This looks great. Can customers add a gift note?'),
          comment(maya, 'Yes. I added gift notes to the feature list, and they fit before launch.'),
        ],
      },
      {
        id: 'products',
        title: 'Product pages and search are ready',
        body: 'All 48 products have their new pages. Search finds products by name, color and size.',
        authorName: maya.authorName,
        hours: null,
        publishedOn: on(10),
        images: [],
        comments: [],
      },
      {
        id: 'demo',
        title: 'First demo is online',
        body: 'The demo link is on this page. Please look at the home page and tell me what you think of the photo sizes.',
        authorName: maya.authorName,
        hours: null,
        publishedOn: on(7),
        images: [],
        comments: [comment(lina, 'The photos look right to us.')],
      },
    ],
  };
}
