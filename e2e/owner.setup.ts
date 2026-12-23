import { expect, test } from '@playwright/test';
import { signIn } from './helpers';
import { OWNER_STATE } from './paths';

// The owner signs in once for all tests, because codes have an hourly limit.
test('the owner signs in', async ({ page }) => {
  await signIn(page, 'maya@northlight.example');
  await expect(page.getByRole('heading', { name: 'All projects' })).toBeVisible();
  await page.context().storageState({ path: OWNER_STATE });
});
