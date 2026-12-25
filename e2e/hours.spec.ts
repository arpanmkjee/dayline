import { expect, test } from '@playwright/test';
import { addCustomer, addProject, daysFromToday, newVisitor, signIn } from './helpers';

test('the agency adds hours to an update, and the customer sees one line', async ({
  page,
  browser,
}) => {
  const { company, email } = await addCustomer(page);
  const { path } = await addProject(page, { start: daysFromToday(-3), company });

  await page.goto(`${path}/edit`);
  const total = page.getByLabel('Agreed hours (optional)');
  await expect(total).toBeHidden();
  await page.getByLabel('Show the hours to your customer').check();
  await total.fill('20');
  await page.getByRole('button', { name: 'Save project' }).click();

  await page.getByRole('link', { name: 'Write an update' }).click();
  await page.getByLabel('What changed?').fill('Search works');
  await page.getByLabel('Tell your customer').fill('It finds every product.');
  await page.getByLabel('Hours (optional)').fill('2.5');
  await page.getByRole('button', { name: 'Publish' }).click();

  const customer = await newVisitor(browser);
  await signIn(customer, email);
  await customer.goto(path);
  const entry = customer.locator('.hours').getByRole('link', { name: 'Search works' });
  await expect(entry).toBeHidden();
  await customer.getByText('2.5 of 20 hours used').click();
  await expect(entry).toBeVisible();
  await expect(customer.locator('.hours')).toContainText('2.5 h');
});
