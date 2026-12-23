import { env } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/app';
import type { Bindings } from '../src/env';
import { ORIGIN } from './helpers';

const open = (overrides: Partial<Bindings>, origin = ORIGIN) =>
  app.fetch(new Request(`${origin}/sign-in`), { ...env, ...overrides });

describe('settings of a live site', () => {
  afterEach(() => vi.restoreAllMocks());

  it('opens with real settings', async () => {
    expect((await open({})).status).toBe(200);
  });

  it.each<[string, Partial<Bindings>]>([
    ['EMAIL_MODE', { EMAIL_MODE: 'log' }],
    ['EMAIL_FROM', { EMAIL_FROM: '' }],
    ['OWNER_EMAIL', { OWNER_EMAIL: 'maya@northlight.example' }],
    ['OWNER_EMAIL', { OWNER_EMAIL: '' }],
    ['TIME_ZONE', { TIME_ZONE: 'Mars/Olympus' }],
    ['AUTH_SECRET', { AUTH_SECRET: 'local-development-only-replace-me-0000' }],
    ['AUTH_SECRET', { AUTH_SECRET: 'short' }],
    ['RESEND_API_KEY', { RESEND_API_KEY: undefined }],
  ])('stays closed when %s is wrong: %j', async (name, overrides) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await open(overrides);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain(name);
    expect(log).toHaveBeenCalledWith(expect.stringContaining(name));
  });

  it('allows test settings on your own computer', async () => {
    const settings = { EMAIL_MODE: 'log', RESEND_API_KEY: undefined };
    expect((await open(settings, 'http://localhost:8787')).status).toBe(200);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await open(settings, 'https://localhost.attacker.test')).status).toBe(503);
  });
});
