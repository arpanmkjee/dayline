import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGES, type Language, pickLanguage, wordsFor } from '../src/i18n';
import { formatDate } from '../src/projects/days';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  count,
  fillProject,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';

/** Every text of a language with its place. Functions get simple values. */
function textsOf(words: object, place = ''): [string, string][] {
  return Object.entries(words).flatMap(([key, value]): [string, string][] => {
    const name = `${place}${key}`;
    if (typeof value === 'function') return [[name, value('1', '2', '3')]];
    return typeof value === 'object' ? textsOf(value, `${name}.`) : [[name, String(value)]];
  });
}

describe('languages', () => {
  it.each([
    [undefined, 'en'],
    ['', 'en'],
    ['de-AT,de;q=0.9,en;q=0.8', 'de'],
    ['fr-FR,fr;q=0.9,ar;q=0.5,en;q=0.4', 'ar'],
    ['en;q=0.2, ar-AE', 'ar'],
    ['de;q=0, constructor', 'en'],
    [';;,,q=', 'en'],
  ])('come from the browser: %s', (header, language) => {
    expect(pickLanguage(header)).toBe(language);
  });

  it.each(['de', 'ar'])('have a text of their own for everything: %s', (language) => {
    const english = new Map(textsOf(wordsFor('en')));
    const same = textsOf(wordsFor(language))
      .filter(([place, text]) => /[a-z]{2}/i.test(text) && english.get(place) === text)
      .map(([place]) => place);
    // These words are the same in German.
    expect(same).toEqual(language === 'de' ? ['plan.demos', 'editor.link'] : []);
  });

  it('write dates in their own way, with the digits 0 to 9', () => {
    expect(formatDate('2027-01-19')).toBe('Tue, Jan 19');
    expect(formatDate('2027-01-19', wordsFor('de'))).toBe('Di., 19. Jan.');
    expect(formatDate('2027-01-19', wordsFor('ar'))).toMatch(/^الثلاثاء، 19 يناير$/);
  });
});

describe('the language of a customer', () => {
  let project: string;
  let path: string;
  let owner: Browser;
  let lina: Browser;
  let mail: ReturnType<typeof catchEmails>;

  beforeEach(async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-19T12:00:00Z'), toFake: ['Date'] });
    mail = catchEmails();
    project = await addProject('Online shop', await addCustomer('Fern & Fold', LINA));
    path = `/projects/${project}`;
    owner = await signInOwner();
    lina = await signInPerson(LINA);
  });

  const choose = (language: string, fields = {}) =>
    lina.post('/settings', { language, updates: 'on', ...fields });
  const html = async (browser: Browser, address: string) => (await browser.get(address)).text();

  it('writes German sentences with one period and large nouns', async () => {
    await owner.post(`${path}/dates`, { title: 'Start', kind: 'key_date', date: '2027-01-26' });
    await choose('de');
    const page = await html(lina, path);
    expect(page).toContain('Als Nächstes: Start, am Di., 26. Jan. Wir brauchen nichts');
    expect(page).toContain('Di., 26. Jan., in 7 Tagen');
    expect(page).toContain('Heute, Di., 19. Jan.<');
  });

  it('changes the pages and the emails for this person only', async () => {
    expect((await choose('ar')).headers.get('Location')).toBe('/settings?notice=settings-saved');
    const page = await html(lina, path);
    expect(page).toContain('<html lang="ar" dir="rtl">');
    expect(page).toContain('اليوم 14<small> من 21');
    expect(await html(owner, path)).toContain('<html lang="en" dir="ltr">');
    await owner.post(`${path}/updates`, { title: 'Search', body: 'Text', action: 'publish' });
    expect(mail.emails[0]?.text).toContain('يمكنك الرد على هذه الرسالة');
  });

  it('leaves no English words of Dayline on the pages', async () => {
    const items = await fillProject(project);
    const token = 'a'.repeat(32);
    await env.DB.prepare('UPDATE projects SET share_token = ?').bind(token).run();
    await lina.post(`${path}/updates/${items.updateId}/comments`, { comment: 'Hello' });
    await lina.post(`${path}/approvals/${items.approvalId}/approve`);
    await choose('ar');
    // What people wrote, and names.
    const own =
      /Dayline|Northlight Studio|Online shop|Summary of|Fern &amp; Fold|Contact at|Maya Rao|Checkout|Build|First demo|Second demo|Shop demo|Final logo|Search is ready|It finds every product\.|Scope\.pdf|Search\.gif|Hello|lina@fernfold\.test|Whole project|The cart is empty after a reload|pay\.example|English|Deutsch|KB|\bB\b/g;
    const stranger = new Browser();
    const arabic = { headers: { 'Accept-Language': 'ar' } };
    const pages = [
      await html(lina, '/projects'),
      await html(lina, path),
      await html(lina, '/settings'),
      await html(lina, '/nothing-here'),
      await (await stranger.request('/sign-in', arabic)).text(),
      await (await stranger.request(`/p/${token}`, arabic)).text(),
      await (await stranger.request(`/emails/${token}`, arabic)).text(),
    ];
    for (const page of pages) {
      expect(page).toContain('dir="rtl"');
      const text = page
        .replace(/<(script|style)\b.*?<\/\1>/gs, '')
        .replace(/<[^>]+?(?:aria-label|placeholder|title|alt)="([^"]*)"[^>]*>/g, ' $1 ')
        .replace(/<[^>]*>/g, ' ')
        .replace(own, '');
      expect(text.match(/[a-z]{2,}/gi) ?? []).toEqual([]);
    }
  });

  it('comes from the browser at the first sign-in, and then stays', async () => {
    const read = () =>
      env.DB.prepare('SELECT language FROM users WHERE email = ?').bind(LINA).first('language');
    const signIn = async (header: string) => {
      const browser = new Browser();
      const post = (address: string, fields: Record<string, string>) =>
        browser.request(address, {
          method: 'POST',
          headers: { Origin: 'https://dayline.example', 'Accept-Language': header },
          body: new URLSearchParams(fields),
        });
      await post('/sign-in', { email: LINA });
      expect((await post('/sign-in/code', { code: mail.lastCode() })).status).toBe(303);
    };
    expect(await read()).toBe(null);
    await signIn('de-DE');
    expect(await read()).toBe('de');
    vi.setSystemTime(Date.now() + 60 * 60 * 1000);
    await signIn('ar');
    expect(await read()).toBe('de');
  });

  it('can be chosen by the owner with the invitation', async () => {
    mail.emails.length = 0;
    await owner.post('/customers', {
      company: 'Muster',
      person: 'Jonas',
      email: 'jonas@muster.test',
      language: 'de',
    });
    expect(mail.emails[0]?.text).toContain('Melden Sie sich mit dieser E-Mail-Adresse an');
  });

  it.each(['fr', 'constructor', ''])('refuses other languages: "%s"', async (language) => {
    expect((await choose(language)).status).toBe(404);
  });

  it.each(Object.keys(LANGUAGES) as Language[])(
    'has settings for everybody: %s',
    async (language) => {
      await choose(language, { weekly: 'on' });
      const page = await html(lina, '/settings');
      expect(page).toContain(wordsFor(language).settings.events.weekly);
      expect(page).toMatch(/name="weekly" value="on" checked/);
    },
  );

  it.each([
    ['updates', ['updates']],
    ['answers', ['answers']],
    ['needs', ['request', 'approval']],
    ['nothing', []],
  ])('sends only the chosen emails: %s', async (chosen, expected) => {
    await lina.post('/settings', { language: 'en', [chosen]: 'on' });
    const getsEmail = async (address: string, fields: Record<string, string>) => {
      mail.emails.length = 0;
      const response = await owner.post(address, fields);
      const isSent = mail.emails.some(({ to }) => to === LINA);
      return { isSent, notice: response.headers.get('Location') };
    };
    const update = { title: 'Search', body: 'Text', action: 'publish' };
    const steps: Record<string, Awaited<ReturnType<typeof getsEmail>>> = {};
    steps.updates = await getsEmail(`${path}/updates`, update);
    const id = await env.DB.prepare('SELECT id FROM updates').first('id');
    steps.answers = await getsEmail(`${path}/updates/${id}/comments`, { comment: 'Hello' });
    steps.request = await getsEmail(`${path}/requests`, { title: 'Logo', neededBy: '' });
    steps.approval = await getsEmail(`${path}/approvals`, { title: 'Demo', details: '' });
    expect(Object.keys(steps).filter((step) => steps[step]?.isSent)).toEqual(expected);
    // The agency knows when nobody gets an email.
    const isAsked = expected.includes('approval');
    expect(steps.approval.notice).toContain(`notice=approval-added${isAsked ? '' : '-quiet'}`);
    // The copy of an approval always arrives.
    mail.emails.length = 0;
    const approval = await env.DB.prepare('SELECT id FROM approvals').first('id');
    await lina.post(`${path}/approvals/${approval}/approve`);
    expect(mail.emails.map(({ to }) => to)).toContain(LINA);
  });

  it('gives no settings page to the agency', async () => {
    expect((await owner.get('/settings')).status).toBe(404);
    expect((await owner.post('/settings', { language: 'de', updates: 'on' })).status).toBe(404);
  });

  describe('with the link in an email', () => {
    const link = async () => {
      mail.emails.length = 0;
      await owner.post(`${path}/updates`, { title: 'Search', body: 'Text', action: 'publish' });
      return /\/emails\/[0-9a-f]{32}/.exec(mail.emails[0]?.text ?? '')?.[0] as string;
    };

    it('changes the emails without a sign-in, and opens nothing else', async () => {
      const address = await link();
      const phone = new Browser();
      expect(await html(phone, address)).toContain(LINA);
      const saved = await phone.post(address, { language: 'de', weekly: 'on' });
      expect(saved.headers.get('Location')).toBe(`${address}?notice=settings-saved`);
      expect(await html(phone, `${address}?notice=settings-saved`)).toContain(
        'Einstellungen gespeichert.',
      );
      expect(phone.cookies.size).toBe(0);
      for (const other of ['/projects', path, '/settings'])
        expect((await phone.get(other)).headers.get('Location')).toBe('/sign-in');
      mail.emails.length = 0;
      await owner.post(`${path}/updates`, { title: 'Next', body: 'Text', action: 'publish' });
      expect(mail.emails).toEqual([]);
    });

    it('stops with its end, and with the access of the person', async () => {
      const address = await link();
      await env.DB.prepare('UPDATE personal_links SET expires_at = 0').run();
      expect((await new Browser().get(address)).status).toBe(404);
      expect(await link()).toBe(address);
      expect((await new Browser().get(address)).status).toBe(200);
      await env.DB.prepare('DELETE FROM memberships').run();
      expect((await new Browser().get(address)).status).toBe(404);
      expect((await new Browser().post(address, { language: 'de', updates: 'on' })).status).toBe(
        404,
      );
    });

    it('does not take the secret of an answer', async () => {
      await link();
      const secret = mail.emails[0]?.reply_to?.slice(6, 38);
      expect((await new Browser().get(`/emails/${secret}`)).status).toBe(404);
      expect(await count('personal_links')).toBeGreaterThan(0);
    });
  });
});
