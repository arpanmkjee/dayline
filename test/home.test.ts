import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseContact } from '../src/home/form';
import { describeSpoken } from '../src/home/spoken';
import { wordsFor } from '../src/i18n';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  count,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';
const ABOUT = { title: 'Shops that open on time.', intro: 'I am Maya.', about: '' };
const CONTACT = { contact: 'maya@northlight.test', place: 'Lisbon', spoken: 'English, Portuguese' };
const WORK = { title: 'A plant shop', text: 'I designed the shop.', shown: 'on' };
const OFFER = { name: 'Shop check', included: 'A test\n\nA list', days: '5', type: 'fixed' };

describe('the home page', () => {
  let owner: Browser;
  let project: string;
  const visitor = new Browser();

  const html = async (browser: Browser, path: string) => (await browser.get(path)).text();
  const page = () => html(visitor, '/');
  const save = async (path: string, values: Record<string, string>) => {
    const response = await owner.post(path, values);
    expect(response.status).toBe(303);
  };
  const turnOn = async () => {
    await save('/home/about', ABOUT);
    await save('/home/contact', CONTACT);
    await save('/home', { status: 'on' });
  };
  const only = (table: string) =>
    env.DB.prepare(`SELECT id FROM ${table}`).first<string>('id') as Promise<string>;

  beforeEach(async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-26T12:00:00Z'), toFake: ['Date'] });
    catchEmails();
    const customer = await addCustomer('Fern & Fold', LINA);
    await env.DB.prepare("UPDATE users SET name = 'Lina Haddad'").run();
    project = await addProject('Secret relaunch', customer);
    owner = await signInOwner();
  });

  it('is off until the owner turns it on, and needs a title and a contact first', async () => {
    expect(await html(owner, '/home')).toContain('To turn it on, first save');
    await save('/home', { status: 'on' });
    expect(await page()).toContain('Dayline: open source');
    await turnOn();
    expect(await page()).toContain('Shops that open on time.');
    await save('/home', { status: 'off' });
    expect(await page()).toContain('Dayline: open source');
  });

  it('gives the page about Dayline its own address, and people their projects', async () => {
    await turnOn();
    expect(await html(visitor, '/dayline')).toContain('Dayline: open source');
    // The sample belongs to the page about Dayline, and leads back to it.
    expect(await html(visitor, '/sample')).toContain('<a href="/dayline">Back to Dayline</a>');
    expect(await html(visitor, '/sample')).not.toContain('href="/"');
    const lina = await signInPerson(LINA);
    for (const browser of [owner, lina]) {
      expect((await browser.get('/')).headers.get('Location')).toBe('/projects');
    }
    const own = new Browser({ PUBLIC_PAGES: 'off' });
    expect(await html(own, '/')).toContain('Shops that open on time.');
    expect((await own.get('/dayline')).status).toBe(404);
  });

  it('is for search engines, but its preview is not', async () => {
    await turnOn();
    expect(await page()).toContain('<meta name="description" content="I am Maya."');
    expect(await page()).not.toContain('noindex');
    expect(await html(owner, '/home/preview')).toContain('noindex');
  });

  it('leaves out every part without content', async () => {
    await turnOn();
    const text = await page();
    for (const id of ['projects', 'say', 'services', 'offers', 'about']) {
      expect(text).not.toContain(`<h2 id="${id}"`);
    }
    expect(text).toContain('<h2 id="contact"');
  });

  it('speaks the language of the visitor, and keeps the texts of the owner', async () => {
    await turnOn();
    const german = await html(visitor, '/?language=de');
    expect(german).toContain('Schreiben Sie mir');
    expect(german).toContain('Ich spreche Englisch und Portugiesisch.');
    expect(german).toContain('Shops that open on time.');
    const arabic = await html(visitor, '/?language=ar');
    expect(arabic).toContain('<html lang="ar" dir="rtl"');
    expect(await html(visitor, '/?language=xx')).toContain('Write to me');
  });

  describe('with a project', () => {
    const finish = () => save(`/projects/${project}/finished`, { status: 'finished' });
    const testify = async (use: string) => {
      const lina = await signInPerson(LINA);
      const words = { words: 'Maya kept every date.', use };
      expect((await lina.post(`/projects/${project}/testimonial`, words)).status).toBe(303);
    };
    const select = async () =>
      save('/home/testimonials', { testimonial: await only('testimonials') });

    beforeEach(turnOn);

    it('shows only what the owner selected and wrote', async () => {
      expect((await owner.post('/home/projects', { ...WORK, project })).status).toBe(404);
      await finish();
      expect(await page()).not.toContain('Finished in');
      expect(await html(owner, '/home')).toContain('Secret relaunch');
      await save('/home/projects', { ...WORK, project });
      const text = await page();
      expect(text).toContain('A plant shop');
      expect(text).toContain('Finished in 21 days');
      expect(text).not.toContain('Secret relaunch');
      expect(text).not.toContain('Fern');
      await save(`/home/projects/${await only('home_projects')}`, { ...WORK, shown: '' });
      expect(await page()).not.toContain('A plant shop');
    });

    it('shows the name of the client only when the owner turns it on', async () => {
      await finish();
      await testify('full');
      await save('/home/projects', { ...WORK, project });
      await select();
      // The words of the client do not stand at a project that keeps its client private.
      expect(await page()).toMatch(/<\/article>[\s\S]*What clients say[\s\S]*Maya kept every date/);
      const id = await only('home_projects');
      await save(`/home/projects/${id}`, { ...WORK, showClient: 'on' });
      const text = await page();
      expect(text).toMatch(/A plant shop[\s\S]*Fern &amp; Fold[\s\S]*Maya kept every date/);
      expect(text).not.toContain('What clients say');
    });

    it('shows a testimonial only while the client allows it', async () => {
      await finish();
      await testify('first');
      expect(await page()).not.toContain('Maya kept every date.');
      await select();
      expect(await page()).toContain('Maya kept every date.');
      expect(await page()).not.toContain('Haddad');
      expect(await page()).not.toContain('Fern');
      await testify('private');
      expect(await page()).not.toContain('Maya kept every date.');
      await select();
      await testify('full');
      expect(await page()).not.toContain('Maya kept every date.');
    });

    it('does not show new words before the owner selects them', async () => {
      await finish();
      await testify('full');
      await select();
      const lina = await signInPerson(LINA);
      await lina.post(`/projects/${project}/testimonial`, { words: 'Other words.', use: 'full' });
      expect(await page()).not.toContain('Other words.');
    });

    it('forgets a deleted project', async () => {
      await finish();
      await save('/home/projects', { ...WORK, project });
      await owner.upload(`/home/projects/${await only('home_projects')}/picture`, 'a', 'GIF89a');
      expect((await env.FILES.list()).keys).toHaveLength(1);
      await save(`/projects/${project}/delete`, { confirm: 'Secret relaunch' });
      expect(await page()).not.toContain('A plant shop');
      expect((await env.FILES.list()).keys).toHaveLength(0);
    });

    it('has one large project, and takes work from outside Dayline', async () => {
      await save('/home/projects', { ...WORK, first: 'on', year: '2023' });
      await save('/home/projects', { ...WORK, title: 'A tea shop', first: 'on', year: '2021' });
      const text = await page();
      expect(text.match(/class="home-first"/g)).toHaveLength(1);
      expect(text).toMatch(/A tea shop[\s\S]*A plant shop[\s\S]*2023/);
    });
  });

  it('shows a picture to everyone only while it is on the page', async () => {
    await save('/home/about', ABOUT);
    const upload = await owner.upload('/home/photo', 'me.gif', 'GIF89a');
    expect(upload.status).toBe(201);
    const path = `/home/pictures/${await env.DB.prepare('SELECT photo_id AS id FROM home_page').first('id')}`;
    expect((await owner.get(path)).headers.get('Content-Type')).toBe('image/gif');
    expect((await visitor.get(path)).status).toBe(404);
    const member = await signInMember('sam@northlight.test', project);
    expect((await member.get(path)).status).toBe(404);
    await turnOn();
    expect((await visitor.get(path)).status).toBe(200);
    // Another photo, and then none, leaves no file behind.
    await owner.upload('/home/photo', 'me.gif', 'GIF89a');
    expect((await env.FILES.list()).keys).toHaveLength(1);
    await save('/home/photo/remove', {});
    expect((await env.FILES.list()).keys).toHaveLength(0);
  });

  it('takes only pictures', async () => {
    expect((await owner.upload('/home/photo', 'me.svg', '<svg/>')).status).toBe(422);
    expect((await owner.upload('/home/photo', 'me.gif', '')).status).toBe(422);
    expect((await env.FILES.list()).keys).toHaveLength(0);
  });

  it('keeps what the owner typed when something is wrong', async () => {
    const services = await owner.post('/home/services', { 'text-0': 'A sentence', tools: 'Figma' });
    expect(services.status).toBe(422);
    const text = await services.text();
    expect(text).toContain('Enter a name for each service.');
    expect(text).toContain('A sentence');
    const steps = await owner.post('/home/experience', { 'name-0': 'Designer' });
    expect(await steps.text()).toContain('Designer');
    const offer = await owner.post('/home/offers', { ...OFFER, days: '0' });
    expect(offer.status).toBe(422);
    expect(await offer.text()).toContain('Shop check');
    expect((await owner.post('/home/projects', { title: 'Only a title' })).status).toBe(422);
    expect(await count('home_projects')).toBe(0);
  });

  it('shows services, tools and steps in their order', async () => {
    await turnOn();
    await save('/home/services', { 'name-1': 'Design', 'name-3': 'Building', tools: 'Figma' });
    await save('/home/experience', { 'year-0': '2014', 'name-0': 'Studio Farol' });
    expect(await page()).toMatch(/Design[\s\S]*Building[\s\S]*Figma[\s\S]*2014[\s\S]*Studio Farol/);
  });

  describe('with a standard offer', () => {
    beforeEach(turnOn);

    it('lets visitors ask about it, with its name in the subject', async () => {
      await save('/home/offers', { ...OFFER, price: 'from €450', shown: 'on' });
      const text = await page();
      expect(text).toContain('from €450');
      expect(text).toContain('href="mailto:maya@northlight.test?subject=Shop%20check"');
      await save(`/home/offers/${await only('offers')}`, OFFER);
      expect(await page()).not.toContain('Shop check');
    });

    it('starts a project with its days, its type and its features', async () => {
      await save('/home/offers', { ...OFFER, type: 'support', days: '' });
      const id = await only('offers');
      const form = await html(owner, `/projects/new?offer=${id}`);
      expect(form).toMatch(/name="name"[^>]*value="Shop check"/);
      expect(form).toMatch(/name="days"[^>]*value=""/);
      expect(form).toMatch(/name="showProblems" value="on" checked/);
      const values = { name: 'Check for Ines', start: '2027-02-01', days: '5', remind: '3' };
      const failed = await owner.post('/projects', { ...values, offer: id });
      expect(failed.status).toBe(422);
      expect(await failed.text()).toContain(`name="offer" value="${id}"`);
      const added = await owner.post('/projects', { ...values, summary: 'A check', offer: id });
      const features = await env.DB.prepare(
        'SELECT title, status FROM features WHERE project_id = ? ORDER BY rowid',
      )
        .bind(added.headers.get('Location')?.slice(10, 46))
        .all();
      expect(features.results).toEqual([
        { title: 'A test', status: 'planned' },
        { title: 'A list', status: 'planned' },
      ]);
    });
  });
});

it('checks the contact, the hours and the links', () => {
  const base = { contact: 'maya@northlight.test', place: '', spoken: '', links: '' };
  const errorsOf = (values: object) => {
    const parsed = parseContact({ ...base, workFrom: '', workTo: '', ...values });
    return parsed.ok ? [] : Object.keys(parsed.errors);
  };
  expect(errorsOf({})).toEqual([]);
  expect(errorsOf({ contact: 'https://northlight.test/write' })).toEqual([]);
  expect(errorsOf({ contact: 'http://northlight.test' })).toEqual(['contact']);
  expect(errorsOf({ contact: 'javascript:alert(1)' })).toEqual(['contact']);
  expect(errorsOf({ workFrom: '09:00', workTo: '17:00' })).toEqual([]);
  expect(errorsOf({ workFrom: '09:00' })).toEqual(['workTo']);
  expect(errorsOf({ workFrom: '17:00', workTo: '09:00' })).toEqual(['workTo']);
  expect(errorsOf({ links: 'https://a.test\njavascript:alert(1)' })).toEqual(['links']);
});

it('translates the names of languages that it knows', () => {
  expect(describeSpoken('English, Deutsch', wordsFor('de'))).toBe('Englisch und Deutsch');
  expect(describeSpoken('english, Klingon', wordsFor('en'))).toBe('English and Klingon');
  expect(describeSpoken('English', wordsFor('ar'))).toBe('الإنجليزية');
});
