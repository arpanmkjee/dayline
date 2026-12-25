import { expect, test } from '@playwright/test';
import { addProject, daysFromToday } from './helpers';

test('the settings of a project become a type for the next one', async ({ page }) => {
  const { path } = await addProject(page, { start: daysFromToday(0), days: 30 });
  await page.goto(`${path}/edit`);
  await page.getByLabel('Let your customer report problems').check();
  await page.getByRole('button', { name: 'Save project' }).click();

  const type = `Care ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto(`${path}/edit`);
  await page.getByText('Save the settings of this project as a type').click();
  await page.getByLabel('Name of the type').fill(type);
  await page.getByRole('button', { name: 'Save type' }).click();
  await expect(page.getByRole('status')).toBeVisible();

  await page.getByRole('link', { name: `Choose ${type}` }).click();
  await expect(page.getByLabel('Number of days')).toHaveValue('30');
  await expect(page.getByLabel('Let your customer report problems')).toBeChecked();
  await expect(page.getByLabel('Project name')).toHaveValue('');
});
