import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyTrash } from '../src/files/trash';
import { findInvoiceFile } from '../src/invoices/repository';
import { readPlan } from '../src/plan/repository';
import { sendReminders } from '../src/projects/reminders';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  count,
  fillProject,
  type ProjectItems,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';

describe('the archive', () => {
  let mail: ReturnType<typeof catchEmails>;
  let owner: Browser;
  let lina: Browser;
  let fern: string;
  let shop: string;
  let path: string;
  let items: ProjectItems;

  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  const archive = (status = 'archived', address = path) =>
    owner.post(`${address}/archived`, { status });
  const storedFiles = async () => (await env.FILES.list()).keys.map(({ name }) => name);

  beforeEach(async () => {
    mail = catchEmails();
    for (const name of await storedFiles()) await env.FILES.delete(name);
    fern = await addCustomer('Fern & Fold', LINA);
    shop = await addProject('Online shop', fern);
    path = `/projects/${shop}`;
    items = await fillProject(shop);
    owner = await signInOwner();
    lina = await signInPerson(LINA);
  });

  describe('for a project', () => {
    it('lets people read it, and nobody change it', async () => {
      await archive();
      for (const browser of [owner, lina]) {
        const page = await html(browser);
        expect(page).toContain('This project is archived.');
        expect(page).toContain('Search is ready');
        expect(page).not.toMatch(/action="[^"]*\/(comments|updates|dates|links|features)/);
        expect(await html(browser, '/projects')).toContain('Archived projects (1)');
      }
      expect((await lina.get(`${path}/files/${items.fileId}`)).status).toBe(200);
      const comment = `${path}/updates/${items.updateId}/comments`;
      expect((await lina.post(comment, { comment: 'Hello' })).status).toBe(409);
      expect((await owner.post(`${path}/features`, { title: 'More' })).status).toBe(409);
      expect((await owner.get(`${path}/edit`)).status).toBe(409);
      expect((await owner.get(`${path}/updates/new`)).status).toBe(409);
      expect(await count('comments')).toBe(0);
    });

    it('opens it again', async () => {
      await archive();
      await archive('open');
      expect((await owner.post(`${path}/features`, { title: 'More' })).status).toBe(303);
      expect(await html(lina, '/projects')).not.toContain('Archived projects');
    });

    it('stops the reminders', async () => {
      await archive();
      await sendReminders(env, new Date('2027-01-30T10:00:00Z'));
      expect(mail.emails).toEqual([]);
    });
  });

  describe('for a customer', () => {
    const customer = () => `/customers/${fern}`;

    it('closes the projects and the sign-in, until it is restored', async () => {
      await archive('archived', customer());
      expect((await lina.get('/projects')).headers.get('Location')).toBe('/sign-in');
      await new Browser().post('/sign-in', { email: LINA });
      expect(mail.emails).toEqual([]);
      expect(await html(owner)).toContain('This project is archived.');
      expect(await html(owner, '/projects/new')).not.toContain('Fern &amp; Fold');
      const person = { person: 'Jonas', email: 'jonas@fernfold.test' };
      expect((await owner.post(`${customer()}/people`, person)).status).toBe(404);

      await archive('open', customer());
      expect(await html(lina)).toContain('This project is archived.');
      await archive('open');
      expect(await html(lina)).not.toContain('This project is archived.');
    });

    it('keeps the access of a person who is at another company too', async () => {
      const harbor = await addCustomer('Harbor Clinic', 'omar@harborclinic.test');
      const booking = `/projects/${await addProject('Booking', harbor)}`;
      await owner.post(`/customers/${harbor}/people`, { person: 'Lina', email: LINA });
      await archive('archived', customer());
      expect((await lina.get(path)).status).toBe(404);
      expect((await lina.get(booking)).status).toBe(200);
      expect(await html(lina, '/projects')).not.toContain('Online shop');
    });

    it('keeps the customer of a project that is restored alone', async () => {
      await archive('archived', customer());
      await archive('open');
      expect(await html(owner, `${path}/edit`)).toMatch(/<option [^>]*selected[^>]*>Fern/);
      expect((await lina.get(path)).status).toBe(303);
    });
  });

  describe('delete', () => {
    it('needs the exact name', async () => {
      for (const address of [path, `/customers/${fern}`]) {
        const response = await owner.post(`${address}/delete`, { confirm: 'something' });
        expect(response.status).toBe(422);
        expect(await response.text()).toContain('This is not the same name.');
      }
      expect([await count('projects'), await count('customers')]).toEqual([1, 1]);
    });

    it('removes a project with its files, also from the archive', async () => {
      const other = await addProject('Booking', fern);
      const { fileId, imageId, paymentId } = await fillProject(other);
      await archive();
      const response = await owner.post(`${path}/delete`, { confirm: 'Online shop' });
      expect(response.headers.get('Location')).toBe('/projects?notice=project-deleted');
      expect([await count('projects'), await count('updates')]).toEqual([1, 1]);
      const invoice = await findInvoiceFile(env.DB, other, paymentId);
      expect(await storedFiles()).toEqual([fileId, imageId, invoice?.fileId].sort());
      expect((await readPlan(env.DB, other)).files).toHaveLength(1);
    });

    it('removes a customer with their projects, and people who are nowhere else', async () => {
      const harbor = await addCustomer('Harbor Clinic', 'omar@harborclinic.test');
      await owner.post(`/customers/${harbor}/people`, { person: 'Lina', email: LINA });
      await owner.post(`/customers/${fern}/people`, {
        person: 'Jonas',
        email: 'jonas@fernfold.test',
      });
      expect(await html(owner, `/customers/${fern}/delete`)).toContain('files: Online shop.');
      await owner.post(`/customers/${fern}/delete`, { confirm: 'Fern & Fold' });
      expect([await count('projects'), await count('customers')]).toEqual([0, 1]);
      const { results } = await env.DB.prepare('SELECT email FROM users ORDER BY email').all();
      expect(results.map(({ email }) => email)).toEqual([
        LINA,
        env.OWNER_EMAIL,
        'omar@harborclinic.test',
      ]);
      expect(await storedFiles()).toEqual([]);
    });

    it('tries again later when the file storage has a problem', async () => {
      const broken = { ...env, FILES: { delete: () => Promise.reject(new Error('offline')) } };
      await env.DB.prepare('DELETE FROM projects').run();
      await expect(emptyTrash(broken as unknown as typeof env)).rejects.toThrow();
      expect(await storedFiles()).toHaveLength(3);
      await emptyTrash(env);
      expect(await storedFiles()).toEqual([]);
      expect(await count('file_trash')).toBe(0);
    });
  });

  it('is not needed to rename a customer', async () => {
    await owner.post(`/customers/${fern}/rename`, { company: 'Fern & Sons' });
    expect(await html(owner, '/customers')).toContain('Fern &amp; Sons');
    const response = await owner.post(`/customers/${fern}/rename`, { company: ' ' });
    expect(response.status).toBe(422);
    expect(await response.text()).toContain('Enter a company name.');
  });

  it('says nothing about a customer that does not exist', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const nobody = `/customers/${crypto.randomUUID()}`;
    for (const action of ['rename', 'archived', 'delete']) {
      expect((await owner.post(`${nobody}/${action}`, { company: 'X' })).status).toBe(404);
    }
  });
});
