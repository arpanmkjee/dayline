import { defineConfig, devices } from '@playwright/test';
import { OWNER_STATE } from './e2e/paths';

const PORT = 8799;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // No retries: a test that passes only sometimes shows a real problem.
  retries: 0,
  fullyParallel: true,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // Lets a computer with its own copy of Chromium use that one.
    // Without a language, Chromium on Linux drops file names with letters such as "ü".
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH,
      env: { ...process.env, LC_ALL: 'C.UTF-8' } as Record<string, string>,
    },
  },
  webServer: {
    command: 'sh e2e/server.sh',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/sign-in`,
    timeout: 60_000,
  },
  projects: [
    { name: 'setup', testMatch: 'owner.setup.ts' },
    ...[
      { name: 'desktop', use: devices['Desktop Chrome'] },
      { name: 'phone', use: devices['Pixel 7'] },
    ].map(({ name, use }) => ({
      name,
      dependencies: ['setup'],
      use: { ...use, storageState: OWNER_STATE },
    })),
  ],
});
