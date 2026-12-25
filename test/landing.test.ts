import type { env } from 'cloudflare:test';
import { describe, expect, it, vi } from 'vitest';
import { Browser } from './helpers';

describe('the public pages', () => {
  const visitor = new Browser();

  it('show the landing page, which search engines may list', async () => {
    const response = await visitor.get('/');
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain('<title>Dayline: open source client portal for freelancers</title>');
    expect(page).toContain('<meta name="description"');
    expect(page).not.toContain('noindex');
  });

  it('show the sample project, always on day 14, without any form', async () => {
    for (const now of ['2027-01-19', '2028-02-29', '2028-12-31']) {
      vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${now}T12:00:00Z`) });
      const page = await (await visitor.get('/sample')).text();
      expect(page).toContain('Day 14<small> of 21');
      expect(page).toContain('in 7 days');
      expect(page).toContain('Can customers add a gift note?');
      expect(page).not.toContain('<form');
      expect(page).toContain('noindex');
    }
  });

  it('let a visitor pick a day of the sample', async () => {
    const page = await (await visitor.get('/sample?day=7')).text();
    expect(page).toContain('First demo: done. Update: First demo is online.</span>');
  });

  it('never read the database', async () => {
    const offline = new Browser({ DB: undefined as unknown as typeof env.DB });
    expect((await offline.get('/dayline')).status).toBe(200);
    expect((await offline.get('/sample')).status).toBe(200);
  });

  it('can be turned off for an own installation', async () => {
    const own = new Browser({ PUBLIC_PAGES: 'off' });
    expect((await own.get('/')).headers.get('Location')).toBe('/projects');
    expect((await own.get('/sample')).status).toBe(404);
  });
});
