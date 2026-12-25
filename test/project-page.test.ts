import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readPlan } from '../src/plan/repository';
import { placeMarks } from '../src/projects/line-of-days';
import {
  addCustomer,
  addProject,
  type Browser,
  catchEmails,
  count,
  signInOwner,
  signInPerson,
} from './helpers';

const TODAY = '2027-01-19';

describe('the project page', () => {
  let owner: Browser;
  let lina: Browser;
  let project: string;
  let path: string;

  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  const write = (title: string, action: string) =>
    owner.post(`${path}/updates`, { title, body: `About ${title}`, action });
  const updateId = async (title: string) =>
    (
      await env.DB.prepare('SELECT id FROM updates WHERE title = ?')
        .bind(title)
        .first<{ id: string }>()
    )?.id;

  beforeEach(async () => {
    catchEmails();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${TODAY}T12:00:00Z`) });
    const customer = await addCustomer('Fern & Fold', 'lina@fernfold.test');
    project = await addProject('Online shop relaunch', customer);
    path = `/projects/${project}`;
    owner = await signInOwner();
    lina = await signInPerson('lina@fernfold.test');
  });

  describe('updates', () => {
    it('show the newest first, with the project day', async () => {
      await write('First demo', 'publish');
      vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
      await write('Checkout works', 'publish');
      const page = await html(lina);
      expect(page).toContain('Day 14, Tue, Jan 19');
      expect(page).toContain('Day 15, Wed, Jan 20');
      expect(page.indexOf('<h3 dir="auto">Checkout works')).toBeLessThan(
        page.indexOf('<h3 dir="auto">First demo'),
      );
    });

    it.each(['draft', '', 'something else'])(
      'stay hidden after the action "%s"',
      async (action) => {
        await write('Secret plan', action);
        expect(await html(owner)).toContain('Secret plan');
        expect(await html(lina)).not.toContain('Secret plan');
        expect(await html(lina, '/projects')).not.toContain('Secret plan');
        expect(await html(owner, '/projects')).not.toContain('Secret plan');
      },
    );

    it('take no comments while they are a draft', async () => {
      await write('Secret plan', 'draft');
      const address = `${path}/updates/${await updateId('Secret plan')}/comments`;
      expect((await lina.post(address, { comment: 'Hello' })).status).toBe(404);
      expect(await count('comments')).toBe(0);
    });

    it('get their day when a draft is published', async () => {
      await write('Order emails', 'draft');
      vi.setSystemTime(Date.parse('2027-01-21T12:00:00Z'));
      const values = { title: 'Order emails', body: 'Ready.', action: 'publish' };
      await owner.post(`${path}/updates/${await updateId('Order emails')}/edit`, values);
      expect(await html(lina)).toContain('Day 16, Thu, Jan 21');
    });

    it('keep their day and stay public when the words change', async () => {
      await write('Order emails', 'publish');
      vi.setSystemTime(Date.parse('2027-01-21T12:00:00Z'));
      const values = { title: 'All order emails', body: 'Ready.', action: 'draft' };
      await owner.post(`${path}/updates/${await updateId('Order emails')}/edit`, values);
      const page = await html(lina);
      expect(page).toContain('All order emails');
      expect(page).toContain('Day 14, Tue, Jan 19');
    });

    it('can be deleted, with their comments', async () => {
      await write('Wrong project', 'publish');
      const address = `${path}/updates/${await updateId('Wrong project')}`;
      await lina.post(`${address}/comments`, { comment: 'Is this for us?' });
      await owner.post(`${address}/delete`);
      expect([await count('updates'), await count('comments')]).toEqual([0, 0]);
    });

    it('need a title and a text', async () => {
      const response = await owner.post(`${path}/updates`, { title: ' ', action: 'publish' });
      expect(response.status).toBe(422);
      const page = await response.text();
      expect(page).toContain('Enter a title.');
      expect(page).toContain('Enter a few sentences.');
    });

    it('show who can read them before they are published', async () => {
      expect(await html(owner, `${path}/updates/new`)).toContain(
        'When you publish, Contact at Fern &amp; Fold gets an email with a link to this update.',
      );
      const nobody = await addProject('Internal');
      expect(await html(owner, `/projects/${nobody}/updates/new`)).toContain(
        'No customer can see this project yet',
      );
    });
  });

  describe('comments', () => {
    let comments: string;

    beforeEach(async () => {
      await write('Checkout works', 'publish');
      comments = `${path}/updates/${await updateId('Checkout works')}/comments`;
    });

    it('show their author, in the order they were written', async () => {
      await lina.post(comments, { comment: 'Can customers add a gift note?' });
      await owner.post(comments, { comment: 'Yes, before launch.' });
      const page = await html(lina);
      expect(page.indexOf('gift note?')).toBeLessThan(page.indexOf('Yes, before launch.'));
      expect(page).toContain('<strong>Contact at Fern &amp; Fold</strong>');
      expect(page).toContain('<strong>Maya Rao</strong> <bdi>Northlight Studio</bdi>');
    });

    it('take no comment from the agency as a comment of a company', async () => {
      await owner.post(comments, { comment: 'Hello.' });
      await lina.post(comments, { comment: 'Hello.' });
      const rows = await env.DB.prepare(
        'SELECT author_role, customer_id IS NULL AS none FROM comments ORDER BY rowid',
      ).all();
      expect(rows.results).toEqual([
        { author_role: 'agency', none: 1 },
        { author_role: 'customer', none: 0 },
      ]);
    });

    it('stay after their author is removed', async () => {
      await lina.post(comments, { comment: 'The photos look right.' });
      await env.DB.prepare("DELETE FROM users WHERE role = 'customer'").run();
      expect(await html(owner)).toContain('The photos look right.');
    });

    it('show as text, never as HTML', async () => {
      await lina.post(comments, { comment: '<script>alert(1)</script>' });
      const page = await html(owner);
      expect(page).not.toContain('<script>alert');
      expect(page).toContain('&lt;script&gt;alert(1)');
    });

    it('cannot be empty or too long, and keep what was typed', async () => {
      expect((await lina.post(comments, { comment: ' ' })).status).toBe(422);
      const long = await lina.post(comments, { comment: 'x'.repeat(2001) });
      expect(long.status).toBe(422);
      const page = await long.text();
      expect(page).toContain('Use 2000 characters or fewer.');
      expect(page).toContain('x'.repeat(2001));
      expect(await count('comments')).toBe(0);
    });
  });

  describe('the plan', () => {
    it('shows features with their status, and changes them together', async () => {
      await owner.post(`${path}/features`, { title: 'Checkout' });
      await owner.post(`${path}/features`, { title: 'Gift notes' });
      const [checkout, gifts] = (await readPlan(env.DB, project)).features;
      await owner.post(`${path}/features/status`, {
        [`status-${checkout?.id}`]: 'done',
        [`status-${gifts?.id}`]: 'remove',
      });
      expect((await readPlan(env.DB, project)).features).toEqual([{ ...checkout, status: 'done' }]);
      expect(await html(lina)).toContain('<span class="pill status-done">Done</span>');
    });

    it('ignores a status that does not exist', async () => {
      await owner.post(`${path}/features`, { title: 'Checkout' });
      const [feature] = (await readPlan(env.DB, project)).features;
      await owner.post(`${path}/features/status`, { [`status-${feature?.id}`]: 'constructor' });
      expect((await readPlan(env.DB, project)).features[0]?.status).toBe('planned');
    });

    it('cannot change a feature of another project', async () => {
      const other = await addProject('Other');
      await owner.post(`/projects/${other}/features`, { title: 'Reminders' });
      const [feature] = (await readPlan(env.DB, other)).features;
      await owner.post(`${path}/features/status`, { [`status-${feature?.id}`]: 'remove' });
      expect((await readPlan(env.DB, other)).features).toHaveLength(1);
    });

    it('shows dates in order, and how far away they are', async () => {
      for (const [title, date] of [
        ['Launch', '2027-01-26'],
        ['Review', TODAY],
        ['Checkout test', '2027-01-20'],
        ['Scope agreed', '2027-01-06'],
      ] as const) {
        await owner.post(`${path}/dates`, { title, date, kind: 'commitment' });
      }
      const page = await html(lina);
      const states = [
        ...page.matchAll(
          /<small class="date-planned">(Not confirmed yet|Today|in \d+ days?)<\/small>/g,
        ),
      ];
      expect(states.map((match) => match[1])).toEqual([
        'Not confirmed yet',
        'Today',
        'in 1 day',
        'in 7 days',
      ]);
      expect(await html(lina, '/projects')).toContain('<bdi>Review</bdi>, Tue, Jan 19');
    });

    describe('for a date in the past', () => {
      let date: string;

      const milestone = async () => (await readPlan(env.DB, project)).milestones[0];

      beforeEach(async () => {
        const fields = { title: 'First demo', date: '2027-01-12', kind: 'commitment' };
        await owner.post(`${path}/dates`, fields);
        date = `${path}/dates/${(await milestone())?.id}`;
      });

      it('never says that it is done, until the agency says so', async () => {
        expect(await html(lina)).toContain('data-text="First demo: not confirmed yet."');
        expect(await html(lina)).not.toContain('Done');
        expect(await html(owner, '/projects')).toContain('1 date needs a status');
        expect(await html(lina, '/projects')).not.toContain('needs a status');
        await owner.post(`${date}/status`, { status: 'done' });
        expect(await html(lina)).toContain('data-text="First demo: done."');
        expect(await html(owner, '/projects')).not.toContain('needs a status');
      });

      it('shows that it is late, also on the list of projects', async () => {
        await owner.post(`${date}/status`, { status: 'late' });
        expect(await html(lina)).toContain('data-text="First demo: late."');
        expect(await html(lina, '/projects')).toContain('1 date is late');
      });

      it('shows the date that was agreed first, also after a second move', async () => {
        await owner.post(`${date}/status`, { status: 'late' });
        await owner.post(`${date}/move`, { date: '2027-01-21' });
        await owner.post(`${date}/move`, { date: '2027-01-22' });
        expect(await milestone()).toMatchObject({
          date: '2027-01-22',
          status: 'planned',
          movedFrom: '2027-01-12',
        });
        expect(await html(lina)).toContain('Moved from Tue, Jan 12');
        await owner.post(`${date}/move`, { date: '2027-01-12' });
        expect((await milestone())?.movedFrom).toBeNull();
      });

      it('refuses a status or a date that does not exist', async () => {
        expect((await owner.post(`${date}/status`, { status: 'moved' })).status).toBe(404);
        const response = await owner.post(`${date}/move`, { date: '2027-02-30' });
        expect(response.status).toBe(422);
        expect(await response.text()).toContain('Enter the new date.');
        expect(await milestone()).toMatchObject({ date: '2027-01-12', status: 'planned' });
      });
    });

    it('is finished only when the agency says so', async () => {
      vi.setSystemTime(Date.parse('2027-01-28T12:00:00Z'));
      expect(await html(lina)).toContain('Day 23, planned 21');
      await owner.post(`${path}/finished`, { status: 'finished' });
      expect(await html(lina)).toContain('Finished Thu, Jan 28');
      await owner.post(`${path}/finished`, { status: 'open' });
      expect(await html(lina)).toContain('Day 23, planned 21');
    });

    it.each([
      ['dates', { title: '', kind: 'commitment', date: TODAY }, 'Enter a name for the date.'],
      ['dates', { title: 'Demo', kind: 'commitment', date: '2027-02-30' }, 'Enter a date.'],
      ['dates', { title: 'Demo', kind: 'other', date: TODAY }, 'Choose a kind from the list.'],
      ['features', { title: '' }, 'Enter a feature.'],
      [
        'links',
        { title: '', kind: 'demo', url: 'https://a.example' },
        'Enter a name for the link.',
      ],
      [
        'links',
        { title: 'A', kind: 'x', url: 'https://a.example' },
        'Choose a kind from the list.',
      ],
      ['links', { title: 'A', kind: 'demo', url: 'javascript:alert(1)' }, 'starts with https://'],
      ['links', { title: 'A', kind: 'demo', url: 'http://a.example' }, 'starts with https://'],
      ['links', { title: 'A', kind: 'demo', url: 'a.example' }, 'starts with https://'],
    ])('refuses wrong %s: %o', async (part, fields, message) => {
      const response = await owner.post(`${path}/${part}`, fields);
      expect(response.status).toBe(422);
      expect(await response.text()).toContain(message);
      const { features, milestones, links } = await readPlan(env.DB, project);
      expect([...features, ...milestones, ...links]).toEqual([]);
    });

    it('adds and removes a link', async () => {
      const link = { title: 'Brand guide', kind: 'document', url: 'https://example.com/a?b=1&c=2' };
      await owner.post(`${path}/links`, link);
      expect(await html(lina)).toContain('href="https://example.com/a?b=1&amp;c=2"');
      const [added] = (await readPlan(env.DB, project)).links;
      await owner.post(`${path}/links/${added?.id}/remove`);
      expect(await html(lina)).not.toContain('Brand guide');
    });
  });

  describe('the payments', () => {
    const PAY = 'https://pay.example/abc?x=1';
    const OPEN = 'Open payment page';

    /** Adds a payment, and returns its address. */
    const add = async (kind: 'full' | 'part', label = '', amount = '') => {
      await owner.post(`${path}/payments`, { kind, label, amount, url: PAY });
      const { payments } = await readPlan(env.DB, project);
      return `${path}/payments/${payments.at(-1)?.id}`;
    };
    const mark = (payment: string, status: string) => owner.post(`${payment}/status`, { status });
    const buttons = (page: string) => page.split(OPEN).length - 1;

    it('give the customer a button for the full amount, and show where it goes', async () => {
      expect(await html(lina)).not.toContain('Payment');
      await add('full', 'Whole project', '$4,800');
      const page = await html(lina);
      expect(page).toContain(`href="${PAY}"`);
      expect(page).toContain('<bdi>Whole project</bdi><small><bdi>$4,800</bdi></small>');
      expect(page).toContain('The payment page is on pay.example.');
      expect(page).not.toContain('Or pay everything at once');
      expect(page).not.toContain('Add a payment');
      expect(page).not.toContain('Mark as');
    });

    it('can be parts, and each part has its own status', async () => {
      const first = await add('part', 'First half');
      await add('part', 'Second half');
      expect(buttons(await html(lina))).toBe(2);
      expect((await mark(first, 'paid')).headers.get('Location')).toBe(
        `${path}?notice=payment-paid`,
      );
      const page = await html(lina);
      expect(page).toContain('1 of 2 parts paid');
      expect(page).toContain('<span class="pill payment-paid">Paid</span>');
      expect(page).toContain('<span class="pill payment-due">Not paid yet</span>');
      expect(buttons(page)).toBe(1);
      await mark(first, 'due');
      expect(buttons(await html(lina))).toBe(2);
    });

    it('let the customer choose, until a part is paid', async () => {
      const first = await add('part', 'First half');
      await add('part', 'Second half');
      await add('full', 'Whole project');
      const before = await html(lina);
      expect(before).toContain('Or pay everything at once');
      expect(buttons(before)).toBe(3);
      await mark(first, 'paid');
      const after = await html(lina);
      expect(after).not.toContain('Whole project');
      expect(buttons(after)).toBe(1);
      expect(await html(owner)).toContain('because a part is paid');
    });

    it('ask for no part after the full amount is paid', async () => {
      await add('part', 'First half');
      await add('part', 'Second half');
      await mark(await add('full', 'Whole project'), 'paid');
      const page = await html(lina);
      expect(page).toContain('Whole project');
      expect(page).not.toContain('First half');
      expect(page).not.toContain('parts paid');
      expect(buttons(page)).toBe(0);
      expect(await html(owner)).toContain('because the full amount is paid');
    });

    it('have at most one full amount', async () => {
      await add('full', 'Whole project');
      const response = await owner.post(`${path}/payments`, {
        kind: 'full',
        label: 'Again',
        amount: '',
        url: PAY,
      });
      expect(response.status).toBe(422);
      expect(await response.text()).toContain('already has a payment for the full amount');
      expect((await readPlan(env.DB, project)).payments).toHaveLength(1);
    });

    it('go away when the agency removes them', async () => {
      const payment = await add('full');
      expect(await html(lina)).toContain('Payment for this project');
      await owner.post(`${payment}/remove`);
      expect(await html(lina)).not.toContain('Payment');
      expect((await owner.post(`${payment}/remove`)).status).toBe(404);
    });

    it('cannot change through another project, or to a status that does not exist', async () => {
      const payment = await add('full');
      const other = payment.replace(project, await addProject('Other project'));
      expect((await mark(other, 'paid')).status).toBe(404);
      expect((await owner.post(`${other}/remove`)).status).toBe(404);
      expect((await mark(payment, 'free')).status).toBe(404);
      expect((await readPlan(env.DB, project)).payments[0]?.status).toBe('due');
    });

    it.each([
      { url: '' },
      { url: 'http://pay.example' },
      { url: 'javascript:alert(1)' },
      { kind: 'part', label: '' },
      { kind: 'gift' },
      { amount: '1'.repeat(31) },
    ])('refuse %o, and keep what was typed', async (wrong) => {
      const values = { kind: 'full', label: 'Second half', amount: '$5', url: PAY, ...wrong };
      const response = await owner.post(`${path}/payments`, values);
      expect(response.status).toBe(422);
      expect(await response.text()).toContain(`value="${values.amount}"`);
      expect((await readPlan(env.DB, project)).payments).toEqual([]);
    });
  });

  describe('the line of days', () => {
    it('names key dates and lists what happened on each day', async () => {
      await owner.post(`${path}/dates`, { title: 'Review', date: TODAY, kind: 'key_date' });
      await write('Checkout works', 'publish');
      await write('Secret plan', 'draft');
      const page = await html(lina);
      expect(page).toContain('data-text="Review. Update: Checkout works."');
      expect(page).toMatch(/line-mark[^>]*>Review</);
    });

    it('picks a day from the address, for browsers without scripts', async () => {
      await owner.post(`${path}/dates`, { title: 'Launch', date: '2027-01-26', kind: 'key_date' });
      const detail = '<strong>Day 21, Tue, Jan 26.</strong> <span>Launch.</span>';
      expect(await html(lina)).not.toContain(detail);
      expect(await html(lina, `${path}?day=21`)).toContain(detail);
      expect(await html(lina, `${path}?day=99`)).toContain('<strong>Today, Tue, Jan 19.</strong>');
    });

    it('gives close days their own row, and leaves out what does not fit', () => {
      expect([...placeMarks([1, 7, 16, 21], 21).values()]).toEqual([0, 0, 0, 0]);
      expect(placeMarks([1, 2, 3, 4, 21], 21)).toEqual(
        new Map([
          [1, 0],
          [2, 1],
          [3, 2],
          [21, 0],
        ]),
      );
      // The word "Today" keeps its place in the first row.
      expect(placeMarks([14, 21], 21, 14)).toEqual(
        new Map([
          [14, 1],
          [21, 0],
        ]),
      );
    });
  });
});
