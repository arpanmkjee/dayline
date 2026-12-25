import { expect, test } from '@playwright/test';
import {
  addCustomer,
  addProject,
  daysFromToday,
  linkInEmail,
  newVisitor,
  openAddForm,
  signIn,
} from './helpers';

test('a customer approves from the email after the sign-in, and the owner has the proof', async ({
  page,
  browser,
}) => {
  const { company, person, email } = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company });
  const title = `Gift cards for ${company}`;
  const form = await openAddForm(page, 'Ask for an approval');
  await form.getByLabel('What does your customer approve?').fill(title);
  await form.getByRole('button', { name: 'Ask for an approval' }).click();
  await expect(page.getByText('Not approved yet')).toBeVisible();

  const customer = await newVisitor(browser);
  await customer.goto(await linkInEmail(email, `${project.name}: please approve "${title}"`));
  await expect(customer).toHaveURL('/sign-in');
  await signIn(customer, email, /#approvals$/);
  const card = customer.getByRole('region', { name: 'What do you need from me?' });
  await expect(card.getByText(title)).toBeInViewport();
  await customer.getByRole('button', { name: 'Approve' }).click();
  await expect(customer.getByRole('status')).toHaveText('Approved. Thank you.');
  await customer.getByText('Approved (1)').click();
  await expect(customer.getByText(`Approved by ${person}`)).toBeVisible();
  await expect(customer.getByRole('button', { name: 'Approve' })).toHaveCount(0);

  await page.goto('/projects');
  await page.getByRole('link', { name: 'Approval records' }).click();
  const record = page.getByRole('article').filter({ hasText: title });
  await expect(record).toContainText(email);
  await expect(record).toContainText(company);
});

test('a short note becomes a draft that the agency publishes', async ({ page }) => {
  await addProject(page, { start: daysFromToday(0) });
  await page.getByRole('link', { name: 'Write an update' }).click();
  await page.getByLabel('Short note').fill('Search is ready\nIt also finds product codes.');
  await page.getByRole('button', { name: 'Write the draft' }).click();
  await expect(page.getByLabel('What changed?')).toHaveValue('Search is ready');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('heading', { name: 'Search is ready' })).toBeVisible();
});
