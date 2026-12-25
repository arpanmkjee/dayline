import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyTrash } from '../src/files/trash';
import { readPlan } from '../src/plan/repository';
import {
  addCustomer,
  addProject,
  Browser,
  count,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';

describe('the invoice of a payment', () => {
  let owner: Browser;
  let lina: Browser;
  let project: string;
  let path: string;
  /** The address of the payment, and of its invoice. */
  let payment: string;
  let invoice: string;

  beforeEach(async () => {
    // The files of earlier tests.
    await emptyTrash(env);
    project = await addProject('Online shop', await addCustomer('Fern & Fold', LINA));
    path = `/projects/${project}`;
    owner = await signInOwner();
    lina = await signInPerson(LINA);
    await owner.post(`${path}/payments`, {
      kind: 'part',
      label: 'First half',
      url: 'https://pay.example/',
    });
    payment = `${path}/payments/${(await readPlan(env.DB, project)).payments[0]?.id}`;
    invoice = `${payment}/invoice`;
  });

  const html = async (browser: Browser) => (await browser.get(path)).text();
  const upload = (name = 'Invoice.pdf', contents = '%PDF', headers = {}) =>
    owner.upload(`${invoice}/file`, name, contents, headers);
  const storedIds = async () => (await env.FILES.list()).keys.map(({ name }) => name);

  it('is a PDF that the customer opens in the browser', async () => {
    expect(await html(lina)).not.toContain('Invoice');
    const saved = await upload('Rechnung für Lina.pdf', '%PDF', { 'X-Invoice-Number': '2027-014' });
    expect(saved.status).toBe(201);
    expect(saved.headers.get('Location')).toBe(`${path}?notice=invoice-added`);
    const page = await html(lina);
    expect(page).toContain(`href="${invoice}"`);
    expect(page).toContain('Invoice <bdi>2027-014</bdi>');
    expect(page).not.toContain('Replace the invoice');
    const response = await lina.get(invoice);
    expect(await response.text()).toBe('%PDF');
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(response.headers.get('Content-Disposition')).toMatch(/^inline; .*Rechnung/);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('is also at the top of the page while the agency asks for the payment', async () => {
    await upload();
    await owner.post(`${payment}/asked`, { asked: 'yes' });
    expect((await html(lina)).split(`href="${invoice}"`)).toHaveLength(3);
  });

  it('can be a link', async () => {
    await owner.post(invoice, { number: '', url: 'https://books.example/14' });
    expect(await html(lina)).toContain('href="https://books.example/14"');
    expect((await lina.get(invoice)).status).toBe(404);
  });

  it('stays after the payment, and in the archive', async () => {
    await upload();
    await owner.post(`${payment}/status`, { status: 'paid' });
    await owner.post(`${path}/archived`, { status: 'archived' });
    const page = await html(lina);
    expect(page).toContain('Paid</span>');
    expect(page).not.toContain('Open payment page');
    expect(page).toContain(`href="${invoice}"`);
    expect((await lina.get(invoice)).status).toBe(200);
  });

  it('is hidden from the team, as the payments are', async () => {
    await upload();
    const member = await signInMember('sam@northlight.test', project);
    expect(await html(member)).not.toContain('nvoice');
    expect((await member.get(invoice)).status).toBe(404);
  });

  it('replaces the earlier one, and leaves nothing in the storage', async () => {
    const before = await storedIds();
    await upload('Wrong.pdf', 'wrong');
    await upload('Right.pdf', 'right');
    expect(await (await lina.get(invoice)).text()).toBe('right');
    expect(await storedIds()).toHaveLength(before.length + 1);
    await owner.post(invoice, { number: '', url: 'https://books.example/14' });
    expect(await storedIds()).toEqual(before);
    expect(await count('invoices')).toBe(1);
  });

  it.each(['/invoice/remove', '/remove'])('is gone from the storage after %s', async (action) => {
    const before = await storedIds();
    await upload();
    await owner.post(payment + action);
    expect((await lina.get(invoice)).status).toBe(404);
    expect(await storedIds()).toEqual(before);
  });

  it('is refused when the file cannot be used', async () => {
    expect((await upload('page.html')).status).toBe(422);
    expect((await upload('Invoice.pdf', '')).status).toBe(422);
    expect((await upload('Invoice.pdf', 'x', { 'X-Invoice-Number': '1'.repeat(41) })).status).toBe(
      422,
    );
    const large = { 'Content-Length': String(5 * 1024 * 1024 + 1) };
    expect((await upload('Invoice.pdf', 'x', large)).status).toBe(413);
    expect(await count('invoices')).toBe(0);
  });

  it.each([
    [{ url: '' }, 'Choose a PDF, or paste a link.'],
    [{ url: 'javascript:alert(1)' }, 'Enter a full link'],
    [{ number: '1'.repeat(41) }, 'Use 40 characters or fewer.'],
  ])('is refused as a link with %o, and keeps what was typed', async (wrong, message) => {
    const values = { number: '2027-014', url: 'https://books.example/14', ...wrong };
    const response = await owner.post(invoice, values);
    expect(response.status).toBe(422);
    const page = await response.text();
    expect(page).toContain(message);
    expect(page).toContain(`value="${values.number}"`);
    expect(await count('invoices')).toBe(0);
  });

  it('leaves nothing in the storage when the payment is gone', async () => {
    const before = await storedIds();
    await owner.post(`${payment}/remove`);
    expect((await upload()).status).toBe(404);
    expect(await storedIds()).toEqual(before);
  });

  it('says so when the storage is full, and keeps the earlier invoice', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await upload();
    const full = new Browser({
      FILES: { put: () => Promise.reject(new Error('full')) } as unknown as KVNamespace,
    });
    for (const [name, value] of owner.cookies) full.cookies.set(name, value);
    expect((await full.upload(`${invoice}/file`, 'New.pdf', 'new')).status).toBe(503);
    expect(await (await lina.get(invoice)).text()).toBe('%PDF');
  });
});
