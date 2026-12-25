import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MARKER } from '../src/replies/address';
import { receiveReply } from '../src/replies/receive';
import { htmlToText, newTextOf } from '../src/replies/text';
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
const OLD = `${MARKER} Write your answer above this line -##`;

interface Sent {
  to?: string;
  from?: string;
  /** The sender that the person sees. */
  shown?: string;
  body?: string;
  headers?: Record<string, string>;
  id?: string;
}

describe('answers by email', () => {
  let mail: ReturnType<typeof catchEmails>;
  let customer: string;
  let path: string;
  let owner: Browser;
  let address: string;

  beforeEach(async () => {
    mail = catchEmails();
    customer = await addCustomer('Fern & Fold', LINA);
    path = `/projects/${await addProject('Online shop', customer)}`;
    owner = await signInOwner();
    // Dayline learns its own address at the first sign-in.
    const browser = new Browser();
    await browser.post('/sign-in', { email: env.OWNER_EMAIL });
    await browser.post('/sign-in/code', { code: mail.lastCode() });
    mail.emails.length = 0;
    await owner.post(`${path}/updates`, {
      title: 'Search is ready',
      body: 'Try it.',
      action: 'publish',
    });
    address = mail.emails[0]?.reply_to as string;
    mail.emails.length = 0;
  });

  /** Sends an email to Dayline, and returns the reason when it comes back. */
  const send = async (sent: Sent = {}) => {
    const { to = address, from = LINA, shown = from, body = 'Looks great.' } = sent;
    const headers = new Headers({
      From: `Lina <${shown}>`,
      To: to,
      Subject: 'Re: Online shop',
      'Message-ID': sent.id ?? `<${crypto.randomUUID()}@mail.test>`,
      'Content-Type': 'text/plain; charset=utf-8',
      ...sent.headers,
    });
    const raw = `${[...headers].map(([name, value]) => `${name}: ${value}`).join('\r\n')}\r\n\r\n${body}`;
    const setReject = vi.fn();
    await receiveReply(
      {
        from,
        to,
        headers,
        raw: new Response(raw).body as ReadableStream<Uint8Array>,
        rawSize: raw.length,
        setReject,
      } as unknown as ForwardableEmailMessage,
      env,
    );
    return setReject.mock.calls[0]?.[0] as string | undefined;
  };
  const comments = async () =>
    (
      await env.DB.prepare('SELECT author_name AS name, body FROM comments ORDER BY rowid').all<{
        name: string;
        body: string;
      }>()
    ).results;

  it('become a comment of the person, and tell the agency', async () => {
    expect(address).toMatch(/^reply\+[0-9a-f]{32}@northlight\.test$/);
    expect(await send({ body: `Looks great.\r\n\r\nOn Tue, Jan 19, 2027:\r\n> ${OLD}` })).toBe(
      undefined,
    );
    expect(await comments()).toEqual([{ name: 'Contact at Fern & Fold', body: 'Looks great.' }]);
    expect(mail.emails.map(({ to }) => to)).toEqual([env.OWNER_EMAIL]);
    // The agency can answer from its email too, and the customer gets that answer.
    const toOwner = mail.emails[0]?.reply_to as string;
    mail.emails.length = 0;
    expect(await send({ to: toOwner, from: env.OWNER_EMAIL, body: 'Thank you.' })).toBe(undefined);
    expect((await comments())[1]).toEqual({ name: 'Maya Rao', body: 'Thank you.' });
    expect(mail.emails.map(({ to }) => to)).toEqual([LINA]);
  });

  it('give each person their own address, that the database does not have', async () => {
    await owner.post(`/customers/${customer}/people`, {
      person: 'Jonas',
      email: 'jonas@fern.test',
    });
    mail.emails.length = 0;
    await owner.post(`${path}/updates`, { title: 'Second', body: 'Text', action: 'publish' });
    const addresses = mail.emails.map(({ reply_to }) => reply_to);
    expect(new Set([...addresses, address]).size).toBe(3);
    const links = JSON.stringify(
      (await env.DB.prepare('SELECT * FROM personal_links').all()).results,
    );
    for (const each of addresses) expect(links).not.toContain(each?.slice(6, 38));
  });

  it.each<[string, () => Sent, string]>([
    [
      'another sender',
      () => ({ from: 'omar@harbor.test' }),
      'Please answer from the email address',
    ],
    ['another shown sender', () => ({ shown: 'omar@harbor.test' }), 'Please answer from'],
    ['a wrong secret', () => ({ to: `reply+${'0'.repeat(32)}@northlight.test` }), 'does not take'],
    ['no secret', () => ({ to: 'reply@northlight.test' }), 'does not take'],
    ['no text', () => ({ body: `> ${OLD}` }), 'no text'],
    ['a text that is too long', () => ({ body: 'a'.repeat(20_000) }), 'longer than'],
  ])('come back with a reason: %s', async (_name, sent, reason) => {
    expect(await send(sent())).toContain(reason);
    expect(await comments()).toEqual([]);
  });

  it('do not work for somebody who lost access, or after the end of the secret', async () => {
    await env.DB.prepare('UPDATE personal_links SET expires_at = 0').run();
    expect(await send()).toContain('does not take');
    await env.DB.prepare('UPDATE personal_links SET expires_at = 9999999999').run();
    await owner.post(`${path}/archived`, { status: 'archived' });
    expect(await send()).toContain('archived');
    await env.DB.prepare('DELETE FROM memberships').run();
    expect(await send()).toContain('does not take');
    expect(await comments()).toEqual([]);
  });

  it('do not work for a team member who left the project', async () => {
    const id = path.split('/')[2] as string;
    await signInMember('sam@northlight.test', id);
    await (await signInPerson(LINA)).post(
      `${path}/updates/${await env.DB.prepare('SELECT id FROM updates').first('id')}/comments`,
      { comment: 'Hello' },
    );
    const sam = mail.emails.find(({ to }) => to.startsWith('sam'))?.reply_to as string;
    await env.DB.prepare('DELETE FROM project_team').run();
    expect(await send({ to: sam, from: 'sam@northlight.test' })).toContain('does not take');
    expect(await comments()).toHaveLength(1);
  });

  it.each<[string, Sent]>([
    ['an out-of-office message', { headers: { 'Auto-Submitted': 'auto-replied' } }],
    ['a list', { headers: { Precedence: 'bulk' } }],
    ['a returned email', { from: '' }],
  ])('stay silent for machines: %s', async (_name, sent) => {
    expect(await send(sent)).toBe(undefined);
    expect(await count('comments')).toBe(0);
    expect(mail.emails).toEqual([]);
  });

  it('give one comment when the same email arrives twice', async () => {
    await send({ id: '<one@mail.test>' });
    await send({ id: '<one@mail.test>' });
    expect(await comments()).toHaveLength(1);
  });

  it('tell the person that a file was not added', async () => {
    const body = [
      '--x',
      'Content-Type: text/plain',
      '',
      'Here is the logo.',
      '--x',
      'Content-Type: image/png; name="logo.png"',
      'Content-Disposition: attachment; filename="logo.png"',
      '',
      'data',
      '--x--',
    ].join('\r\n');
    await send({ body, headers: { 'Content-Type': 'multipart/mixed; boundary=x' } });
    expect((await comments())[0]?.body).toBe('Here is the logo.');
    expect(mail.emails.map(({ to }) => to)).toEqual([env.OWNER_EMAIL, LINA]);
    expect(mail.emails[1]?.text).toContain(path);
  });

  it('go to the owner when there is no address for answers', async () => {
    const browser = new Browser({ REPLY_ADDRESS: '' });
    for (const [name, value] of owner.cookies) browser.cookies.set(name, value);
    await browser.post(`${path}/updates`, { title: 'Second', body: 'Text', action: 'publish' });
    expect(mail.emails[0]?.reply_to).toBe(env.OWNER_EMAIL);
    expect(mail.emails[0]?.text).not.toContain(MARKER);
  });
});

describe('the new text of an answer', () => {
  it.each([
    [
      'Gmail',
      `Yes, do it.\n\nOn Tue, Jan 19, 2027 at 9:00 AM Maya Rao <\nhello@a.test> wrote:\n\n> ${OLD}\n> Text`,
    ],
    [
      'Gmail in German',
      `Yes, do it.\n\nAm Di., 19. Jan. 2027 um 09:00 Uhr schrieb Maya <hello@a.test>:\n\n> ${OLD}`,
    ],
    [
      'Gmail in Arabic',
      `Yes, do it.\n\n\u202bفي الثلاثاء، 19 يناير 2027 في 9:00 كتب Maya <\u202ahello@a.test\u202c>:\u202c\n\n> ${OLD}`,
    ],
    [
      'Apple Mail',
      `Yes, do it.\n\n> On 19. Jan 2027, at 09:00, Maya <hello@a.test> wrote:\n> \n> ${OLD}`,
    ],
    [
      'Outlook',
      `Yes, do it.\n\n________________________________\nFrom: Maya <hello@a.test>\nSent: Tuesday\n\n${OLD}`,
    ],
    [
      'Outlook without a line',
      `Yes, do it.\n\nVon: Maya <hello@a.test>\nGesendet: Dienstag\n\n${OLD}`,
    ],
    ['old Outlook', `Yes, do it.\n\n-----Original Message-----\nFrom: Maya\n${OLD}`],
    ['a signature', 'Yes, do it.\n\n-- \nLina\nFern & Fold'],
    ['nothing old', 'Yes, do it.\n'],
  ])('leaves the old email out: %s', (_name, text) => {
    expect(newTextOf(text)).toBe('Yes, do it.');
  });

  it('keeps lines that only look like an old email', () => {
    const text = 'Two things:\n- the logo\n- the date: 19 January\n\nThanks!';
    expect(newTextOf(text)).toBe(text);
    expect(newTextOf(`I want these:\n\nOn Tue 9:00 Maya wrote:\n> ${OLD}`)).toBe('I want these:');
  });

  it('reads an email that has only HTML, and is fast with a hostile one', () => {
    const html = `<style>p{}</style><p>Yes &amp; <b>no</b></p><script>x</script><blockquote>${OLD}</blockquote>`;
    expect(newTextOf(htmlToText(html))).toBe('Yes & no');
    const start = performance.now();
    for (const part of ['<', '<style', '<!--', '&#', '<blockquote', '<br', '</p '])
      htmlToText(part.repeat(60_000 / part.length));
    expect(performance.now() - start).toBeLessThan(500);
  });
});
