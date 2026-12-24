import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addCustomer, addProject, daysFromToday, openAddForm, publishUpdate } from './helpers';

test('every page fits the screen, is accessible and has no errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  const { company } = await addCustomer(page);
  // Sixty days is the longest line.
  const { path } = await addProject(page, { start: daysFromToday(-40), days: 60, company });

  for (const title of ['Scope agreed', 'A longer name for the first demo', 'Launch']) {
    const dates = await openAddForm(page, 'Add a date');
    await dates.getByLabel('Name of the date').fill(title);
    await dates.getByLabel('Date', { exact: true }).fill(daysFromToday(title.length - 10));
    await dates.getByRole('button', { name: 'Add a date' }).click();
  }
  const feature = await openAddForm(page, 'Add a feature');
  await feature.getByLabel('Feature').fill('Checkout');
  await feature.getByRole('button', { name: 'Add a feature' }).click();
  const request = await openAddForm(page, 'Ask for something');
  await request.getByLabel('What do you need?').fill('Final logo');
  await request.getByRole('button', { name: 'Ask for something' }).click();
  await page.goto('/team');
  await page.getByLabel('Name', { exact: true }).fill('Sam Lee');
  await page.getByLabel('Email address').fill(`sam-${crypto.randomUUID()}@example.com`);
  await page.getByRole('button', { name: 'Add and invite' }).click();
  await page.goto(path);
  await publishUpdate(page, 'An update');

  const addresses = [
    '/projects',
    path,
    `${path}/updates/new`,
    `${path}/edit`,
    '/projects/new',
    '/customers',
    '/team',
    `${path}/delete`,
  ];
  for (const address of addresses) {
    await page.goto(address);
    await check(address);
  }
  await page.goto(path);
  const link = await page.getByLabel('Public link', { exact: true }).last().inputValue();
  await page.context().clearCookies();
  for (const address of ['/', '/sample', '/sign-in', link]) {
    await page.goto(address);
    await check(address);
  }
  expect(errors).toEqual([]);

  async function check(address: string) {
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, `sideways scroll on ${address}`).toBe(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const found = violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`);
    expect(found, `accessibility problems on ${address}`).toEqual([]);
  }
});
