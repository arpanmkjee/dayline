import { applyD1Migrations, env } from 'cloudflare:test';
import { afterEach, beforeEach, vi } from 'vitest';

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

beforeEach(async () => {
  // Everything else goes with them.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM users'),
    env.DB.prepare('DELETE FROM customers'),
    env.DB.prepare('DELETE FROM projects'),
    env.DB.prepare('DELETE FROM settings'),
    env.DB.prepare('DELETE FROM approval_records'),
    env.DB.prepare('DELETE FROM home_projects'),
    env.DB.prepare('DELETE FROM offers'),
    env.DB.prepare('DELETE FROM home_page'),
    env.DB.prepare('INSERT INTO home_page (id) VALUES (1)'),
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});
