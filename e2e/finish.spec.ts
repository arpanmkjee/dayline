import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addCustomer, addProject, daysFromToday, newVisitor, signIn } from './helpers';

test('one click saves a picture, without the names', async ({ page }) => {
  const customer = await addCustomer(page);
  await addProject(page, { start: daysFromToday(-13), company: customer.company });
  const panel = page.getByRole('region', { name: 'Picture to share' });
  await expect(panel.getByRole('img')).toHaveAccessibleName(/"Day 14 of 21"/);
  await expect(panel.getByLabel('Show the project name')).not.toBeChecked();
  await expect(panel.getByLabel('Show the customer name')).not.toBeChecked();

  const save = async () => {
    const download = page.waitForEvent('download');
    await panel.getByRole('button', { name: 'Save picture' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('day-14-of-21.png');
    return readFile(await file.path());
  };
  const plain = await save();
  expect(plain.subarray(1, 4).toString()).toBe('PNG');
  // The width and the height of a PNG.
  expect([plain.readUInt32BE(16), plain.readUInt32BE(20)]).toEqual([2400, 1260]);
  expect(await save()).toEqual(plain);

  await panel.getByText('Show the customer name').click();
  const named = await save();
  expect(named).not.toEqual(plain);
  await panel.getByText('Show the customer name').click();
  expect(await save()).toEqual(plain);
});

test('a finished project tells the customer how it went', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(-9), company: customer.company });
  await page.getByRole('button', { name: 'Mark as finished' }).click();
  await expect(page.getByRole('img', { name: /"Finished in 10 days"/ })).toBeVisible();

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  await expect(visitor.getByRole('region', { name: 'How long did it take?' })).toContainText(
    '10 days',
  );
  await expect(visitor.getByRole('region', { name: 'Picture to share' })).toHaveCount(0);
  for (const each of [page, visitor]) {
    expect((await new AxeBuilder({ page: each }).analyze()).violations).toEqual([]);
  }
});
