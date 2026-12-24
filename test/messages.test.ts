import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyTrash } from '../src/files/trash';
import { deleteUnusedImages } from '../src/images/repository';
import { imageTypeOf } from '../src/images/rules';
import { readText, toPlainText } from '../src/messages/text';
import { videoIn } from '../src/messages/video';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  count,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';
const OMAR = 'omar@harborclinic.test';
const LOOM = '0123456789abcdef0123456789abcdef';

describe('the marks in a message', () => {
  const link = (url: string, text = url) => ({ kind: 'link', text, url });

  it('make bold text, lists and links', () => {
    expect(readText('Hello **big** news.\nSee https://a.example/x.\n\n- One\n- **Two**')).toEqual([
      {
        kind: 'paragraph',
        parts: [
          { kind: 'text', text: 'Hello ' },
          { kind: 'bold', parts: [{ kind: 'text', text: 'big' }] },
          { kind: 'text', text: ' news.\nSee ' },
          link('https://a.example/x'),
          { kind: 'text', text: '.' },
        ],
      },
      {
        kind: 'list',
        ordered: false,
        items: [
          [{ kind: 'text', text: 'One' }],
          [{ kind: 'bold', parts: [{ kind: 'text', text: 'Two' }] }],
        ],
      },
    ]);
    expect(readText('1. One\n2. Two\n- Three').map((block) => block.kind)).toEqual([
      'list',
      'list',
    ]);
    expect(readText('**[the demo](https://a.example/)**')).toEqual([
      {
        kind: 'paragraph',
        parts: [{ kind: 'bold', parts: [link('https://a.example/', 'the demo')] }],
      },
    ]);
  });

  it.each([
    '2 * 3 * 4 = 24',
    '**',
    '** not bold',
    'a - b',
    '-5 degrees',
    '[words](javascript:alert(1))',
    '[words](/projects)',
    'javascript:alert(1)',
  ])('leave other text as it is: %s', (text) => {
    expect(readText(text)).toEqual([{ kind: 'paragraph', parts: [{ kind: 'text', text }] }]);
  });

  it('keep brackets that belong to a link, and drop the one that does not', () => {
    const urls = (text: string) =>
      readText(text).flatMap((block) =>
        block.kind === 'paragraph'
          ? block.parts.flatMap((part) => (part.kind === 'link' ? part.url : []))
          : [],
      );
    expect(urls('(see https://a.example/b)')).toEqual(['https://a.example/b']);
    expect(urls('https://a.example/b_(c)')).toEqual(['https://a.example/b_(c)']);
  });

  it('are read fast, whatever somebody writes', () => {
    const parts = ['**a', '[', '[a](https://', 'https://a.example/', '!', '- ', '*', '('];
    const start = performance.now();
    for (const part of parts) readText(part.repeat(4000 / part.length));
    expect(performance.now() - start).toBeLessThan(200);
  });

  it('are not in an email', () => {
    expect(toPlainText('**Ready:** see [the demo](https://a.example/).')).toBe(
      'Ready: see the demo (https://a.example/).',
    );
  });
});

describe('video links', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s', 'youtube', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'youtube', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/shorts/dQw4w9WgXcQ', 'youtube', 'dQw4w9WgXcQ'],
    [`https://www.loom.com/share/${LOOM}?sid=1`, 'loom', LOOM],
    [`https://www.loom.com/share/My-demo-${LOOM}`, 'loom', LOOM],
  ])('are found: %s', (url, provider, id) => {
    expect(videoIn(url)).toEqual({ provider, id });
    expect(readText(`Look:\n${url}`)[1]?.kind).toBe('video');
  });

  it.each([
    'https://www.youtube.com/@channel',
    'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
    'https://evil.example/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v="><script>',
    'https://www.loom.com/share/short',
  ])('are not found: %s', (url) => {
    expect(videoIn(url)).toBeNull();
  });
});

describe('messages', () => {
  let owner: Browser;
  let lina: Browser;
  let omar: Browser;
  let path: string;

  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  const upload = async (browser: Browser, name = 'Logo.gif') => {
    const response = await browser.upload(`${path}/images`, name, 'GIF89a');
    expect(response.status).toBe(201);
    return (await response.json<{ id: string }>()).id;
  };
  const write = async (body: string, images: string[] = [], action = 'publish') => {
    const fields: [string, string][] = [
      ['title', 'News'],
      ['body', body],
      ['action', action],
    ];
    for (const id of images) fields.push(['image', id]);
    const response = await owner.post(`${path}/updates`, fields);
    const update = await env.DB.prepare('SELECT id FROM updates ORDER BY rowid DESC').first<{
      id: string;
    }>();
    return { response, address: `${path}/updates/${update?.id}` };
  };
  const storedFiles = async () => (await env.FILES.list()).keys.map(({ name }) => name);

  beforeEach(async () => {
    catchEmails();
    for (const name of await storedFiles()) await env.FILES.delete(name);
    path = `/projects/${await addProject('Online shop', await addCustomer('Fern', LINA))}`;
    await addProject('Booking', await addCustomer('Harbor', OMAR));
    owner = await signInOwner();
    lina = await signInPerson(LINA);
    omar = await signInPerson(OMAR);
  });

  it('show their marks, and never HTML from the text', async () => {
    const { address } = await write('**Big** <b>news</b>\n- One');
    await lina.post(`${address}/comments`, { comment: 'See [this](https://a.example/"x)' });
    const page = await html(lina);
    expect(page).toContain('<strong>Big</strong> &lt;b&gt;news&lt;/b&gt;');
    expect(page).toContain('<ul class="prose" dir="auto"><li>One</li></ul>');
    expect(page).toContain('<a href="https://a.example/%22x" target="_blank"');
  });

  it('show a video as a picture, and load nothing from the provider', async () => {
    await write('https://youtu.be/dQw4w9WgXcQ');
    const response = await lina.get(path);
    const page = await response.text();
    expect(page).toContain('data-player="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?');
    expect(page).toContain('<img src="/videos/youtube/dQw4w9WgXcQ"');
    expect(page).not.toContain('<iframe');
    expect(response.headers.get('Content-Security-Policy')).toContain(
      'frame-src https://www.youtube-nocookie.com https://www.loom.com;',
    );
  });

  it('show the same in the preview', async () => {
    const image = await upload(owner);
    const response = await owner.post(`${path}/preview`, { body: '**Soon**', image });
    const page = await response.text();
    expect(page).toMatch(/^<div class="message-content"><p class="prose" dir="auto"><strong>Soon/);
    expect(page).toContain(`${path}/images/${image}`);
  });

  describe('with images', () => {
    it('reach everyone on the project, and nobody else', async () => {
      const [ours, theirs] = [await upload(owner), await upload(lina)];
      const { address } = await write('Look', [ours]);
      await lina.post(`${address}/comments`, { comment: '', image: theirs });
      for (const id of [ours, theirs]) {
        for (const browser of [owner, lina]) {
          const response = await browser.get(`${path}/images/${id}`);
          expect(response.headers.get('Content-Type')).toBe('image/gif');
          expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
          expect(await response.text()).toBe('GIF89a');
          expect(await html(browser)).toContain(`${path}/images/${id}`);
        }
        expect((await omar.get(`${path}/images/${id}`)).status).toBe(404);
        expect((await new Browser().get(`${path}/images/${id}`)).status).toBe(303);
      }
    });

    it('stay hidden from the customer while the update is a draft', async () => {
      const image = await upload(owner);
      expect((await lina.get(`${path}/images/${image}`)).status).toBe(404);
      const { address } = await write('Look', [image], 'draft');
      expect((await lina.get(`${path}/images/${image}`)).status).toBe(404);
      await owner.post(`${address}/edit`, { title: 'News', body: '', image, action: 'publish' });
      expect((await lina.get(`${path}/images/${image}`)).status).toBe(200);
    });

    it('use only new images of their author', async () => {
      const image = await upload(owner);
      const { address } = await write('Look', []);
      const response = await lina.post(`${address}/comments`, { comment: '', image });
      expect(response.status).toBe(422);
      expect(await html(lina)).not.toContain(image);
      // An image that is in a message stays there.
      const { address: first } = await write('First', [image]);
      await write('Second', [image]);
      const row = await env.DB.prepare('SELECT update_id FROM images').first();
      expect(first).toContain(row?.update_id as string);
    });

    it('keep the images when something else was wrong', async () => {
      const image = await upload(lina);
      const { address } = await write('Look');
      const comment = { comment: 'x'.repeat(2001), image };
      const response = await lina.post(`${address}/comments`, comment);
      expect(response.status).toBe(422);
      expect(await response.text()).toContain(`<input type="hidden" name="image" value="${image}"`);
    });

    it('take six images at most', async () => {
      const images = [];
      for (let number = 0; number < 7; number += 1) images.push(await upload(owner));
      const { response } = await write('Look', images);
      expect(response.status).toBe(422);
      expect(await response.text()).toContain('Use 6 images or fewer.');
    });

    it('delete an image that is taken out, and all with the update', async () => {
      const [first, second] = [await upload(owner), await upload(owner)] as [string, string];
      const { address } = await write('Look', [first, second]);
      const fields = { title: 'News', body: 'Look', action: 'publish', image: second };
      await owner.post(`${address}/edit`, fields);
      expect(await storedFiles()).toEqual([second]);
      const comment = await upload(lina);
      await lina.post(`${address}/comments`, { comment: 'Nice', image: comment });
      await owner.post(`${address}/delete`);
      expect([await count('images'), (await storedFiles()).length]).toEqual([0, 0]);
    });

    it('forget images that were never sent, after a day', async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
      await write('Look', [await upload(owner)]);
      await upload(lina);
      await deleteUnusedImages(env.DB);
      expect(await count('images')).toBe(2);
      vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
      await deleteUnusedImages(env.DB);
      await emptyTrash(env);
      expect([await count('images'), (await storedFiles()).length]).toEqual([1, 1]);
    });
  });

  describe('refuse an upload', () => {
    it.each([
      ['<svg xmlns="http://www.w3.org/2000/svg"/>', 422],
      ['<script>alert(1)</script>', 422],
      ['', 422],
    ])('that is no picture: %s', async (contents, status) => {
      expect((await lina.upload(`${path}/images`, 'a.png', contents)).status).toBe(status);
      expect(await count('images')).toBe(0);
    });

    it('that is too large', async () => {
      const headers = { 'Content-Length': String(5 * 1024 * 1024 + 1) };
      const response = await lina.upload(`${path}/images`, 'a.gif', 'GIF89a', headers);
      expect(response.status).toBe(413);
    });

    it('to a project of another customer', async () => {
      expect((await omar.upload(`${path}/images`, 'a.gif', 'GIF89a')).status).toBe(404);
      expect(await storedFiles()).toEqual([]);
    });

    it('from a customer who sent too many today', async () => {
      const user = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(LINA).first();
      await env.DB.prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 30)
         INSERT INTO images (id, project_id, uploaded_by, name, type, created_at)
         SELECT 'x' || i, ?, ?, 'a', 'image/gif', unixepoch() FROM n`,
      )
        .bind(path.split('/').at(-1), user?.id)
        .run();
      expect((await lina.upload(`${path}/images`, 'a.gif', 'GIF89a')).status).toBe(429);
      expect(await count('images')).toBe(30);
      await upload(owner);
    });

    it('when the storage is full, and leave nothing behind', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const full = new Browser({
        FILES: { put: () => Promise.reject(new Error('full')) } as unknown as KVNamespace,
      });
      for (const [name, value] of lina.cookies) full.cookies.set(name, value);
      expect((await full.upload(`${path}/images`, 'a.gif', 'GIF89a')).status).toBe(503);
      expect(await count('images')).toBe(0);
    });
  });

  describe('the picture of a video', () => {
    const answer = (type: string) => new Response('picture', { headers: { 'Content-Type': type } });

    it('comes from YouTube through the app', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(answer('image/jpeg'));
      const response = await lina.get('/videos/youtube/dQw4w9WgXcQ');
      expect(vi.mocked(fetch).mock.lastCall?.[0]).toBe(
        'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      );
      expect(response.headers.get('Content-Type')).toBe('image/jpeg');
    });

    it('comes from Loom only when Loom has it', async () => {
      const says = (thumbnail_url: string) =>
        vi.mocked(fetch).mockResolvedValueOnce(Response.json({ thumbnail_url }));
      says('https://cdn.loom.com/a.gif').mockResolvedValueOnce(answer('image/gif'));
      expect((await lina.get(`/videos/loom/${LOOM}`)).status).toBe(200);
      says('https://evil.example/a.gif');
      expect((await lina.get(`/videos/loom/${LOOM}`)).status).toBe(404);
    });

    it('is never something else', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(answer('text/html'));
      expect((await lina.get('/videos/youtube/dQw4w9WgXcQ')).status).toBe(404);
      for (const address of ['/videos/other/dQw4w9WgXcQ', '/videos/youtube/short']) {
        expect((await lina.get(address)).status).toBe(404);
      }
    });
  });
});

it('knows a picture by its first bytes', () => {
  const type = (...bytes: number[]) => imageTypeOf(new Uint8Array(bytes).buffer);
  expect(type(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)).toBe('image/png');
  expect(type(0xff, 0xd8, 0xff, 0xe0)).toBe('image/jpeg');
  expect(type(...new TextEncoder().encode('RIFF1234WEBP'))).toBe('image/webp');
  expect(type(...new TextEncoder().encode('RIFF1234WAVE'))).toBeNull();
});
