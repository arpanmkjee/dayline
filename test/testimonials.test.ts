import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { describeFacts, factsOf } from '../src/testimonials/repository';
import { firstNameOf, isShortened, publicName, quoted } from '../src/testimonials/rules';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';
const WORDS = 'We never had to ask. The shop opened on the day that Maya promised.';
const SHORT = 'The shop opened on the day that Maya promised.';
const QUESTION = 'How was it to work with us?';

describe('a testimonial', () => {
  let customer: string;
  let path: string;
  let mail: ReturnType<typeof catchEmails>;
  let owner: Browser;
  let lina: Browser;

  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  const finish = () => owner.post(`${path}/finished`, { status: 'finished' });
  const send = (use = 'full', words = WORDS) => lina.post(`${path}/testimonial`, { words, use });
  const row = () => env.DB.prepare('SELECT * FROM testimonials').first<Record<string, unknown>>();
  const list = () => html(owner, '/home');
  const propose = async (short = SHORT) =>
    owner.post(`/testimonials/${(await row())?.id}/short`, { short });

  beforeEach(async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-26T12:00:00Z'), toFake: ['Date'] });
    mail = catchEmails();
    customer = await addCustomer('Fern & Fold', LINA);
    await env.DB.prepare("UPDATE users SET name = 'Lina Haddad'").run();
    path = `/projects/${await addProject('Shop', customer)}`;
    owner = await signInOwner();
    lina = await signInPerson(LINA);
  });

  it('is asked for only when the project is finished, and only from the customer', async () => {
    expect(await html(lina)).not.toContain(QUESTION);
    expect((await send()).status).toBe(404);
    await finish();
    expect(await html(lina)).toContain(QUESTION);
    expect(await html(owner)).not.toContain(QUESTION);
    expect((await owner.post(`${path}/testimonial`, { words: WORDS, use: 'full' })).status).toBe(
      404,
    );
    expect(await row()).toBeNull();
  });

  it('is private unless the person selects something else', async () => {
    await finish();
    expect(await html(lina)).toMatch(/value="private" checked/);
    expect(await html(lina)).not.toMatch(/value="(full|first)" checked/);
    expect((await send('everything')).status).toBe(404);
    expect(await row()).toBeNull();
  });

  it('is not asked for again after "No, thank you"', async () => {
    await finish();
    await lina.post(`${path}/testimonial`, { action: 'none' });
    expect(await html(lina)).not.toContain(QUESTION);
    expect(await list()).toContain('There are no testimonials yet.');
    expect(mail.emails).toEqual([]);
  });

  it('goes to the owner, without its words in the email', async () => {
    await finish();
    await send();
    expect(mail.emails).toHaveLength(1);
    expect(mail.emails[0]).toMatchObject({
      to: env.OWNER_EMAIL,
      subject: 'Shop: Lina Haddad wrote a testimonial',
    });
    expect(mail.emails[0]?.text).not.toContain('never had to ask');
    expect(await html(lina)).toContain('may publish it as: Lina Haddad, Fern &amp; Fold');
    const page = await list();
    expect(page).toContain('“We never had to ask.');
    expect(page).toContain('Finished in 21 days');
    expect(page).toContain('since Jan 26, 2027');
  });

  it('shows the form again with an error, and keeps what was typed', async () => {
    await finish();
    const empty = await send('first', ' ');
    expect(empty.status).toBe(422);
    const page = await empty.text();
    expect(page).toContain('Enter one or two sentences.');
    expect(page).toMatch(/value="first" checked/);
    expect((await send('full', 'a'.repeat(501))).status).toBe(422);
    expect(await row()).toBeNull();
  });

  it('shows the full name nowhere in the text and picture when only the first name is allowed', async () => {
    await finish();
    await send('first');
    expect(await list()).toContain(`data-copy="“${WORDS}” Lina"`);
    const picture = await html(owner, `/testimonials/${(await row())?.id}/picture`);
    expect(picture).toContain('Lina');
    expect(picture).not.toContain('Haddad');
    expect(picture).not.toContain('Fern &amp; Fold');
  });

  it('has nothing to share while it is private', async () => {
    await finish();
    await send('private');
    const page = await list();
    expect(page).toContain('Private. Only you can read it');
    expect(page).not.toContain('data-copy');
    expect((await owner.get(`/testimonials/${(await row())?.id}/picture`)).status).toBe(404);
    expect((await propose()).status).toBe(404);
  });

  it('can be taken back at any time, also in the archive, and the owner hears about it', async () => {
    await finish();
    await send();
    await owner.post(`${path}/archived`, { status: 'archived' });
    await send('private');
    expect(mail.emails.at(-1)?.subject).toContain('changed the permission');
    expect(mail.emails.at(-1)?.text).toContain('change it there too');
    expect(await row()).toMatchObject({ permission: 'private', words: WORDS });
    await lina.post(`${path}/testimonial`, { action: 'none' });
    expect(mail.emails.at(-1)?.subject).toContain('took back a testimonial');
    expect(await row()).toMatchObject({ permission: 'private', words: null });
    expect(await list()).not.toContain('never had to ask');
    expect(await html(lina)).not.toContain(QUESTION);
  });

  it('stays with the person when the project is opened again', async () => {
    await finish();
    await send();
    await owner.post(`${path}/finished`, { status: 'open' });
    expect(await html(lina)).toContain('Change it or take it back');
  });

  it('gets shorter only when the person approves exactly that text', async () => {
    await finish();
    await send();
    expect((await propose('The shop opened early.')).status).toBe(422);
    expect((await propose()).headers.get('Location')).toBe(
      '/home?open=testimonials&notice=testimonial-short#testimonials',
    );
    expect(mail.emails.at(-1)).toMatchObject({
      to: LINA,
      subject: 'Northlight Studio asks about your words',
    });
    expect(await html(lina)).toContain('Use the shorter text');
    expect(await list()).toContain(`data-copy="“${WORDS}”`);

    const answer = (short: string, answer: string) =>
      lina.post(`${path}/testimonial/short`, { short, answer });
    await answer('Another text', 'yes');
    expect(await row()).toMatchObject({ short: null, proposal: SHORT });
    await answer(SHORT, 'yes');
    expect(await row()).toMatchObject({ words: WORDS, short: SHORT, proposal: null });
    expect(await list()).toContain(`data-copy="“${SHORT}”`);

    // The approval was for the earlier words.
    await send('full', 'Other words now.');
    expect(await row()).toMatchObject({ short: null });
  });

  it('keeps the full text when the person says no', async () => {
    await finish();
    await send();
    await propose();
    await lina.post(`${path}/testimonial/short`, { short: SHORT, answer: 'no' });
    expect(await row()).toMatchObject({ short: null, proposal: null });
    expect(mail.emails.at(-1)?.subject).toContain('did not approve');
  });

  it('sends no email about a shorter text to a person who chose to get none', async () => {
    await finish();
    await send();
    await env.DB.prepare('UPDATE users SET email_needs = 0').run();
    expect((await propose()).headers.get('Location')).toContain('testimonial-short-quiet');
    expect(mail.emails).toHaveLength(1);
  });

  it('belongs to one person: a colleague is asked too, and cannot read it', async () => {
    await owner.post(`/customers/${customer}/people`, {
      person: 'Jonas Weber',
      email: 'jonas@fernfold.test',
    });
    const jonas = await signInPerson('jonas@fernfold.test');
    await finish();
    await send();
    const page = await html(jonas);
    expect(page).toContain(QUESTION);
    expect(page).not.toContain('never had to ask');
    await jonas.post(`${path}/testimonial/short`, { short: SHORT, answer: 'yes' });
    expect(await row()).toMatchObject({ short: null });
  });

  it('is never on the page of a team member or a visitor', async () => {
    const token = await env.DB.prepare('SELECT share_token FROM projects').first('share_token');
    const visitor = new Browser();
    expect(await html(visitor, `/p/${token}`)).not.toContain(QUESTION);
    await finish();
    expect(await html(visitor, `/p/${token}`)).toContain('Sign in to answer');
    expect(await html(visitor, `/p/${token}`)).not.toContain('name="words"');
    await send();
    const member = await signInMember('sam@northlight.test', path.split('/')[2] as string);
    for (const page of [await html(visitor, `/p/${token}`), await html(member)]) {
      expect(page).not.toContain('never had to ask');
      expect(page).not.toContain(QUESTION);
    }
  });

  it('is deleted by the owner without a new question', async () => {
    await finish();
    await send();
    await owner.post(`/testimonials/${(await row())?.id}/remove`);
    expect(await list()).toContain('There are no testimonials yet.');
    expect(await html(lina)).not.toContain(QUESTION);
  });

  it.each([
    ['de', 'Wie war die Zusammenarbeit mit uns?'],
    ['ar', 'كيف كان العمل معنا؟'],
  ])('is asked for in the language of the customer: %s', async (language, question) => {
    await env.DB.prepare('UPDATE users SET language = ? WHERE email = ?')
      .bind(language, LINA)
      .run();
    await finish();
    expect(await html(lina)).toContain(question);
  });
});

describe('the rules for the words', () => {
  it('allow to leave words out, and nothing else', () => {
    const original = 'It was not slow, it was good.';
    expect(isShortened('It was good!', original)).toBe(true);
    expect(isShortened('it WAS slow', original)).toBe(true);
    expect(isShortened('It was very good', original)).toBe(false);
    expect(isShortened('good was it', original)).toBe(false);
    expect(isShortened(original, original)).toBe(false);
    expect(isShortened('…', original)).toBe(false);
    expect(isShortened('العمل في موعده', 'كان العمل ممتازًا في موعده')).toBe(true);
  });

  it('show only the name that is allowed', () => {
    const person = { personName: 'Dr. Lina Haddad', company: 'Fern & Fold' };
    expect(firstNameOf(person.personName)).toBe('Lina');
    expect(publicName(person, 'first')).toEqual({ person: 'Lina', company: '' });
    expect(publicName(person, 'full')).toEqual({
      person: 'Dr. Lina Haddad',
      company: 'Fern & Fold',
    });
  });

  it('use the quotation marks of the text', () => {
    expect(quoted('Good')).toBe('“Good”');
    expect(quoted('عمل جيد')).toBe('«عمل جيد»');
  });

  it('describe the project as it was', () => {
    const kept = { status: 'done', movedFrom: null, wasLate: 0 } as never;
    const late = { status: 'late', movedFrom: null, wasLate: 1 } as never;
    expect(describeFacts(factsOf('2027-01-06', null, [kept]))).toBe('');
    expect(describeFacts(factsOf('2027-01-06', '2027-01-06', []))).toBe('Finished in 1 day');
    expect(describeFacts(factsOf('2027-01-06', '2027-01-26', [kept, late]))).toBe(
      'Finished in 21 days, 1 of 2 dates kept',
    );
  });
});
