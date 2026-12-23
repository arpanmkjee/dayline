import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { describeSize, disposition, readFileName } from '../src/files/rules';
import { readPlan } from '../src/plan/repository';
import {
  addCustomer,
  addProject,
  Browser,
  count,
  ORIGIN,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.example';

describe('files', () => {
  let owner: Browser;
  let lina: Browser;
  let project: string;
  let files: string;

  const upload = async (name: string, contents = 'contents') => {
    expect((await owner.upload(files, name, contents)).status).toBe(201);
    const id = (await readPlan(env.DB, project)).files.at(-1)?.id;
    return { id, address: `${files}/${id}` };
  };

  beforeEach(async () => {
    project = await addProject('Online shop', await addCustomer('Fern & Fold', LINA));
    files = `/projects/${project}/files`;
    owner = await signInOwner();
    lina = await signInPerson(LINA);
  });

  it('reach the customer unchanged, always as a download', async () => {
    const { address } = await upload('page.html', '<script>alert(1)</script>');
    const response = await lina.get(address);
    expect(await response.text()).toBe('<script>alert(1)</script>');
    expect(response.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(response.headers.get('Content-Disposition')).toMatch(
      /^attachment; filename="page.html"/,
    );
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('open in the browser only when they are a PDF', async () => {
    const pdf = await upload('Scope.PDF', '%PDF');
    const response = await lina.get(`${pdf.address}/view`);
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(response.headers.get('Content-Disposition')).toMatch(/^inline;/);
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const page = await (await lina.get(`/projects/${project}`)).text();
    expect(page).toContain(`${pdf.address}/view`);

    for (const name of ['page.html', 'picture.svg', 'Scope.pdf.html']) {
      const other = await upload(name);
      expect((await lina.get(`${other.address}/view`)).status).toBe(404);
    }
  });

  it('are gone from the page and the storage when removed', async () => {
    const { id, address } = await upload('Scope.pdf');
    await owner.post(`${address}/remove`);
    expect((await lina.get(address)).status).toBe(404);
    expect(await env.FILES.get(id as string)).toBeNull();
  });

  it('are refused when they are empty, too large or without a name', async () => {
    const send = async (name: string, contents: string, headers = {}) =>
      (await owner.upload(files, name, contents, headers)).status;
    expect(await send('empty.txt', '')).toBe(422);
    expect(await send('large.zip', 'x', { 'Content-Length': String(20 * 1024 * 1024 + 1) })).toBe(
      413,
    );
    expect(await send('a.txt', 'x', { 'X-File-Name': '' })).toBe(422);
    expect(await send('a.txt', 'x', { 'X-File-Name': '%E0%A4%A' })).toBe(422);
    expect(await count('files')).toBe(0);
  });

  it('cannot come from a form, such as one on another website', async () => {
    const body = new FormData();
    body.set('file', new File(['x'], 'evil.pdf'));
    for (const Origin of [ORIGIN, 'https://evil.example']) {
      const response = await owner.request(files, { method: 'POST', headers: { Origin }, body });
      expect(response.status).toBeGreaterThanOrEqual(400);
    }
    expect(await count('files')).toBe(0);
  });

  it('show a clear message when the storage is full', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const full = new Browser({
      FILES: { put: () => Promise.reject(new Error('full')) } as unknown as KVNamespace,
    });
    for (const [name, value] of owner.cookies) full.cookies.set(name, value);
    const response = await full.upload(files, 'a.txt', 'x');
    expect(response.status).toBe(503);
    expect(await response.text()).toContain('storage may be full');
    expect(await count('files')).toBe(0);
  });

  it('keep the size limit for everything that is not an upload', async () => {
    const response = await owner.post(`/projects/${project}/features`, {
      title: 'x'.repeat(70_000),
    });
    expect(response.status).toBe(413);
  });
});

describe('file names', () => {
  it.each([
    ['Angebot für Lina.pdf', 'Angebot für Lina.pdf'],
    ['C:\\fakepath\\plan.pdf', 'plan.pdf'],
    ['../../etc/passwd', 'passwd'],
    ['invoice\u202Efdp.exe', 'invoicefdp.exe'],
    ['a\r\nSet-Cookie: x=1.txt', 'aSet-Cookie: x=1.txt'],
    [`${'x'.repeat(300)}.pdf`, `${'x'.repeat(146)}.pdf`],
    ['   ', null],
  ])('are made safe: %j', (name, safe) => {
    expect(readFileName(encodeURIComponent(name))).toBe(safe);
  });

  it('keep every letter in the download header', () => {
    expect(disposition('attachment', 'Für "Lina" (1).pdf')).toBe(
      `attachment; filename="F_r _Lina_ (1).pdf"; filename*=UTF-8''F%C3%BCr%20%22Lina%22%20%281%29.pdf`,
    );
  });

  it('come with a size that people can read', () => {
    expect([200, 2048, 5_400_000].map(describeSize)).toEqual(['200 bytes', '2 KB', '5.1 MB']);
  });
});
