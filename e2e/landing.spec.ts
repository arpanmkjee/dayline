import { expect, test } from '@playwright/test';
import { newVisitor } from './helpers';

test('a visitor goes from the landing page to the sample and to the sign-in', async ({
  browser,
}) => {
  const visitor = await newVisitor(browser);
  await visitor.goto('/dayline');
  await visitor.getByRole('link', { name: 'See the sample project' }).click();
  await expect(visitor.getByRole('heading', { name: 'Online shop relaunch' })).toBeVisible();
  await visitor.getByRole('link', { name: 'Day 7' }).click();
  await expect(visitor.getByText('Update: First demo is online.')).toBeVisible();
  await visitor.getByRole('link', { name: 'Back to Dayline' }).click();
  await visitor.getByRole('link', { name: 'Sign in' }).click();
  await expect(visitor).toHaveURL('/sign-in');
});

test('the logo leads a signed-in person to their projects', async ({ page }) => {
  await page.goto('/customers');
  await page.getByRole('link', { name: 'Dayline' }).click();
  await expect(page).toHaveURL('/projects');
});
