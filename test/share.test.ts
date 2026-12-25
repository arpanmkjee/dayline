import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { addPayment } from '../src/plan/repository';
import { createUpdate } from '../src/updates/repository';
import {
  addCustomer,
  addPicture,
  addProject,
  Browser,
  catchEmails,
  fillProject,
  ORIGIN,
  type ProjectItems,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';

describe('the public link', () => {
  let mail: ReturnType<typeof catchEmails>;
  let fern: string;
  let shop: string;
  let items: ProjectItems;
  let owner: Browser;
  let visitor: Browser;

  const linkOf = async (project = shop) => {
    const token = await env.DB.prepare('SELECT share_token FROM projects WHERE id = ?')
      .bind(project)
      .first<string>('share_token');
    return token && `/p/${token}`;
  };
  const open = async () => (await linkOf()) as string;
  const change = (status: string) => owner.post(`/projects/${shop}/link`, { status });
  const edit = (customer: string) =>
    owner.post(`/projects/${shop}/edit`, {
      name: 'Online shop relaunch',
      summary: 'A faster shop.',
      start: '2027-01-06',
      days: '21',
      remind: '3',
      customer,
    });

  beforeEach(async () => {
    mail = catchEmails();
    fern = await addCustomer('Fern & Fold', LINA);
    shop = await addProject('Online shop relaunch', fern);
    items = await fillProject(shop);
    owner = await signInOwner();
    visitor = new Browser();
  });

  it('is on for a new project, and shows it without signing in', async () => {
    const link = await open();
    expect(link).toMatch(/^\/p\/[0-9a-f]{32}$/);
    const response = await visitor.get(link);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    const page = await response.text();
    for (const text of ['Search is ready', 'First demo', 'Checkout', 'Final logo', 'noindex']) {
      expect(page).toContain(text);
    }
  });

  it('is different for each project', async () => {
    expect(await linkOf(await addProject('Another project'))).not.toBe(await linkOf());
  });

  it('shows comments, but has no form', async () => {
    const lina = await signInPerson(LINA);
    await lina.post(`/projects/${shop}/updates/${items.updateId}/comments`, { comment: 'Lovely!' });
    const page = await (await visitor.get(await open())).text();
    expect(page).toContain('Lovely!');
    expect(page).toContain(`href="/projects/${shop}/updates/${items.updateId}"`);
    expect(page).not.toContain('<form');
  });

  it('never shows a draft or its pictures', async () => {
    const draft = { title: 'Hidden draft', body: 'Not ready.' };
    const id = await createUpdate(env.DB, shop, draft, null, 'Maya Rao');
    const picture = await addPicture(shop, id);
    const link = await open();
    expect(await (await visitor.get(link)).text()).not.toContain('Hidden draft');
    expect((await visitor.get(`${link}/images/${picture}`)).status).toBe(404);
    expect((await visitor.get(`${link}/images/${items.imageId}`)).status).toBe(200);
  });

  it('keeps documents and the payment behind the sign-in', async () => {
    const pay = {
      kind: 'part',
      label: 'Second half',
      amount: '$2,500',
      url: 'https://pay.example/secret',
    } as const;
    await addPayment(env.DB, shop, pay);
    await env.DB.prepare(
      "UPDATE links SET kind = 'document', url = 'https://docs.example/secret'",
    ).run();
    const page = await (await visitor.get(await open())).text();
    expect(page).toContain('Scope.pdf');
    expect(page).toContain('Payment and documents');
    expect(page).toContain('Open with my email');
    for (const secret of [
      'pay.example',
      '2,500',
      'docs.example',
      items.fileId,
      'nvoice',
      '2027-014',
    ]) {
      expect(page).not.toContain(secret);
    }
    const file = await visitor.get(`/projects/${shop}/files/${items.fileId}`);
    expect(file.headers.get('Location')).toBe('/sign-in');
    const invoice = await visitor.get(`/projects/${shop}/payments/${items.paymentId}/invoice`);
    expect(invoice.headers.get('Location')).toBe('/sign-in');
  });

  it('does not open the pictures of another project', async () => {
    const other = await fillProject(await addProject('Appointment booking'));
    expect((await visitor.get(`${await open()}/images/${other.imageId}`)).status).toBe(404);
  });

  it('stops at once when it is off, and does not come back', async () => {
    const first = await open();
    const response = await change('off');
    expect(response.headers.get('Location')).toBe(`/projects/${shop}?notice=public-link-off`);
    for (const path of [first, `${first}/images/${items.imageId}`]) {
      expect((await visitor.get(path)).status).toBe(404);
    }
    await change('on');
    expect(await open()).not.toBe(first);
    expect((await visitor.get(first)).status).toBe(404);
    expect((await visitor.get(await open())).status).toBe(200);
  });

  it('stays off when the project is saved, also for another customer', async () => {
    const harbor = await addCustomer('Harbor Clinic', 'omar@harborclinic.test');
    await change('off');
    await edit(harbor);
    expect(await linkOf()).toBeNull();
  });

  it('can be replaced', async () => {
    const first = await open();
    await change('new');
    expect((await visitor.get(first)).status).toBe(404);
    expect((await visitor.get(await open())).status).toBe(200);
  });

  it('changes when the project gets another customer, and only then', async () => {
    const harbor = await addCustomer('Harbor Clinic', 'omar@harborclinic.test');
    const first = await open();
    await edit(fern);
    expect(await open()).toBe(first);
    await edit(harbor);
    expect(await open()).not.toBe(first);
    expect((await visitor.get(first)).status).toBe(404);
  });

  it('does not work for an archived customer, and can be turned off in the archive', async () => {
    const link = await open();
    await owner.post(`/projects/${shop}/archived`, { status: 'archived' });
    const archived = await visitor.get(link);
    expect(archived.status).toBe(200);
    expect(await archived.text()).not.toContain('Sign in to comment');
    await owner.post(`/customers/${fern}/archived`, { status: 'archived' });
    expect((await visitor.get(link)).status).toBe(404);
    expect((await change('off')).status).toBe(303);
    expect(await linkOf()).toBeNull();
  });

  it('gives a signed-in customer the page where they can write', async () => {
    const lina = await signInPerson(LINA);
    const response = await lina.get(await open());
    expect(response.headers.get('Location')).toBe(`/projects/${shop}`);
  });

  it('shows the agency what a visitor sees', async () => {
    const page = await owner.get(await open());
    expect(page.status).toBe(200);
    expect(await page.text()).not.toContain('Edit project');
  });

  it('can be copied by a team member, but not changed', async () => {
    const sam = await signInMember('sam@northlight.test', shop);
    const page = await (await sam.get(`/projects/${shop}`)).text();
    expect(page).toContain(`${ORIGIN}${await open()}`);
    expect(page).not.toContain(`action="/projects/${shop}/link"`);
  });

  it('is not on the page of a customer', async () => {
    const page = await (await (await signInPerson(LINA)).get(`/projects/${shop}`)).text();
    expect(page).not.toContain(await open());
  });

  it('is in the emails to the customer while it is on', async () => {
    const publish = () =>
      owner.post(`/projects/${shop}/updates`, { title: 'News', body: 'Text', action: 'publish' });
    await publish();
    const text = mail.emails.at(-1)?.text ?? '';
    const path = text.match(new RegExp(`${ORIGIN}(/p/\\S+)`))?.[1] as string;
    expect(text).toContain('Anyone who has the link in this email can read the project.');
    const target = (await visitor.get(path)).headers.get('Location');
    expect(target).toMatch(new RegExp(`^${await open()}#update-`));

    await change('off');
    await publish();
    const second = mail.emails.at(-1)?.text;
    expect(second).toContain(`${ORIGIN}/projects/${shop}/updates/`);
    expect(second).not.toContain('Anyone who has the link');
  });

  it('is not in the emails to the agency', async () => {
    const lina = await signInPerson(LINA);
    await lina.post(`/projects/${shop}/updates/${items.updateId}/comments`, { comment: 'Hi' });
    expect(mail.emails.at(-1)?.to).toBe(env.OWNER_EMAIL);
    expect(mail.emails.at(-1)?.text).not.toContain('/p/');
  });
});
