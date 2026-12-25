import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addCustomer, addProject, daysFromToday, linkInEmail, newVisitor, signIn } from './helpers';

const PICTURE = {
  name: 'cart.gif',
  mimeType: 'image/gif',
  buffer: Buffer.from('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', 'base64'),
};

test('a customer reports a problem, follows it, and opens it again', async ({ page, browser }) => {
  const { company, email, person } = await addCustomer(page);
  const { path, name } = await addProject(page, { start: daysFromToday(-3), company });
  await page.goto(`${path}/edit`);
  await page.getByLabel('Let your customer report problems').check();
  await page.getByRole('button', { name: 'Save project' }).click();

  const customer = await newVisitor(browser);
  await signIn(customer, email);
  await customer.goto(path);
  const list = customer.getByRole('region', { name: 'Problems' });
  // Before the first report, there is only a link.
  await expect(list).toHaveCount(0);
  const form = customer.locator('details', { hasText: 'Report a problem' });
  await form.getByText('Report a problem').click();
  await form.getByLabel('What is wrong?').fill('The cart is empty');
  await form.locator('input[type="file"]').setInputFiles(PICTURE);
  await expect(form.locator('.attachments img')).toBeVisible();
  await form.getByRole('button', { name: 'Send' }).click();
  await expect(customer.getByRole('status')).toContainText('We got your report.');
  // The page opens the new report, so the customer sees that it arrived.
  await expect(list.getByText('Received')).toBeVisible();
  await expect(list.getByRole('img', { name: 'cart.gif' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page: customer }).analyze();
  expect(violations).toEqual([]);

  await page.goto(
    await linkInEmail('maya@northlight.example', `${name}: ${person} reported a problem`),
  );
  await page.getByRole('button', { name: 'Mark as fixed' }).click();
  await expect(page.getByRole('status')).toContainText('Marked as fixed.');

  await customer.goto(await linkInEmail(email, `${name}: a problem is fixed`));
  await expect(list.getByText('None open, 1 fixed')).toBeVisible();
  await list.getByRole('button', { name: 'Still a problem' }).click();
  await expect(customer.getByRole('status')).toHaveText('The problem is open again.');
  await expect(list.getByText('1 open')).toBeVisible();
});
