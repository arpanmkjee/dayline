import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        // Vitest needs this. The app itself uses no Node.js modules.
        compatibilityFlags: ['nodejs_compat'],
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations('./migrations'),
          AGENCY_NAME: 'Northlight Studio',
          OWNER_NAME: 'Maya Rao',
          OWNER_EMAIL: 'maya@northlight.test',
          TIME_ZONE: 'UTC',
          EMAIL_MODE: 'resend',
          EMAIL_FROM: 'Dayline <hello@northlight.test>',
          REPLY_ADDRESS: 'reply@northlight.test',
          PUBLIC_PAGES: 'on',
          AUTH_SECRET: 'test-secret-that-is-long-enough-0000',
          RESEND_API_KEY: 'test-key',
        },
      },
    })),
  ],
  test: { include: ['test/**/*.test.ts'], setupFiles: ['./test/setup.ts'] },
});
