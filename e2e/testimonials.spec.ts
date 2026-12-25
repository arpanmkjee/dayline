import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addCustomer, addProject, daysFromToday, newVisitor, signIn } from './helpers';

test('a customer answers once, and approves a shorter text', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(-20), company: customer.company });
  await page.getByRole('button', { name: 'Mark as finished' }).click();
  await expect(page.getByRole('status')).toHaveText('Project finished.');

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  const question = visitor.getByRole('region', { name: 'How was it to work with us?' });
  await expect(question.getByLabel(/^No, only for/)).toBeChecked();
  expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([]);
  await question.getByLabel('One or two sentences').fill('It was fast, clear and good.');
  await question.getByLabel(/^Yes, with my name and company/).check();
  await question.getByRole('button', { name: 'Send' }).click();
  await expect(visitor.getByRole('status')).toHaveText('Thank you for your words.');

  await page.goto('/testimonials');
  const item = page.getByRole('article').filter({ hasText: customer.company });
  await expect(item).toContainText('Finished in 21 days');
  await item.getByText('Shorten', { exact: true }).click();
  await item.getByLabel('Shorter text').fill('It was good.');
  await item.getByRole('button', { name: 'Ask your customer' }).click();
  await expect(page.getByRole('status')).toContainText('Your customer gets an email.');
  await expect(item.locator('blockquote')).toHaveText('“It was fast, clear and good.”');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await visitor.goto(project.path);
  await visitor.getByRole('button', { name: 'Use the shorter text' }).click();
  await expect(visitor.getByRole('status')).toHaveText('Saved.');
  await page.reload();
  await expect(item.locator('blockquote')).toHaveText('“It was good.”');

  await item.getByRole('link', { name: 'Make a picture' }).click();
  await expect(page.getByRole('img', { name: /It was good/ })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save picture' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('testimonial.png');
  expect((await readFile(await file.path())).subarray(1, 4).toString()).toBe('PNG');

  await visitor.goto(project.path);
  await visitor.getByText('Change it or take it back').click();
  await visitor.getByRole('button', { name: 'Delete my words' }).click();
  await expect(visitor.getByRole('status')).toHaveText('Your words are deleted.');
  await expect(visitor.getByText('How was it to work with us?')).toHaveCount(0);
  await page.goto('/testimonials');
  await expect(item).toHaveCount(0);
});

test('the text of a testimonial is copied with one click', async ({ page, browser, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(-3), company: customer.company });
  await page.getByRole('button', { name: 'Mark as finished' }).click();
  await expect(page.getByRole('status')).toHaveText('Project finished.');
  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  await visitor.getByLabel('One or two sentences').fill('Good work.');
  await visitor.getByLabel(/^Yes, only with my first name/).check();
  await visitor.getByRole('button', { name: 'Send' }).click();
  await expect(visitor.getByRole('status')).toBeVisible();

  await page.goto('/testimonials');
  const item = page.getByRole('article').filter({ hasText: customer.company });
  await item.getByRole('button', { name: 'Copy text' }).click();
  await expect(item.getByText('Text copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('“Good work.” Contact');
});
