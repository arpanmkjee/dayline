import { expect, test } from '@playwright/test';
import {
  addCustomer,
  addProject,
  customerCard,
  daysFromToday,
  linkInEmail,
  newVisitor,
  openAddForm,
  publishUpdate,
  signIn,
} from './helpers';

test('the agency says what happened on a date', async ({ page }) => {
  await addProject(page, { start: daysFromToday(-5) });
  const form = await openAddForm(page, 'Add a date');
  await form.getByLabel('Name of the date').fill('First demo');
  await form.getByLabel('Date', { exact: true }).fill(daysFromToday(-2));
  await form.getByRole('button', { name: 'Add a date' }).click();
  const dates = page.getByRole('region', { name: 'Key dates' });
  await expect(dates).toContainText('Not confirmed yet');

  await dates.getByLabel('Change First demo').click();
  await dates.getByRole('button', { name: 'Mark as late' }).click();
  await expect(page.getByRole('status')).toHaveText('Marked as late.');
  await dates.getByLabel('Change First demo').click();
  await dates.getByLabel('New date').fill(daysFromToday(3));
  await dates.getByRole('button', { name: 'Move the date' }).click();
  await expect(dates).toContainText('in 3 days');
  await expect(dates).toContainText('Moved from');

  await page.getByRole('button', { name: 'Mark as finished' }).click();
  await expect(page.locator('.position')).toContainText('Finished');
});

test('the agency asks for something, and the customer sees it first', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  const form = await openAddForm(page, 'Ask for something');
  await form.getByLabel('What do you need?').fill('Final logo');
  await form.getByLabel('Needed by').fill(daysFromToday(2));
  await form.getByRole('button', { name: 'Ask for something' }).click();
  await expect(page.getByRole('status')).toContainText('Your customer sees it');

  const visitor = await newVisitor(browser);
  const subject = `${project.name}: Northlight Studio needs something from you`;
  // The public link in the email opens the project without a sign-in.
  await visitor.goto(await linkInEmail(customer.email, subject));
  const waiting = visitor.getByRole('region', { name: 'What do you need from me?' });
  await expect(waiting).toContainText('Final logo');
  await expect(waiting.getByRole('button')).toHaveCount(0);

  // A customer who is signed in answers under the newest update.
  await publishUpdate(page, 'Emails are ready');
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  await expect(visitor.getByLabel('Your question or comment')).toBeHidden();
  await waiting.getByRole('link', { name: 'Answer' }).click();
  await expect(visitor.getByLabel('Your question or comment')).toBeInViewport();

  await page.getByRole('button', { name: /^Received/ }).click();
  await expect(page.getByRole('status')).toHaveText('Marked as received.');
  await visitor.reload();
  await expect(waiting).toContainText('Nothing now');
});

test('a new person gets an invitation that leads to the sign-in', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const visitor = await newVisitor(browser);
  const subject = `Northlight Studio opened a project page for ${customer.company}`;
  await visitor.goto(await linkInEmail(customer.email, subject));
  await expect(visitor).toHaveURL('/sign-in');
  const card = customerCard(page, customer);
  await card.getByRole('button', { name: 'Invite again' }).click();
  await expect(page.getByRole('status')).toHaveText('Invitation sent.');
});

test('projects and customers can be renamed, archived, restored and deleted', async ({ page }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  await page.getByRole('link', { name: 'Edit project' }).click();
  await page.getByText('Archive or delete this project').click();
  await page.getByRole('button', { name: 'Archive project' }).click();
  await expect(page.getByText('This project is archived.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Write an update' })).toHaveCount(0);
  await page.goto('/projects');
  await page.getByText(/^Archived projects/).click();
  await page.getByRole('link', { name: project.name }).click();
  await page.getByRole('button', { name: 'Restore project' }).click();
  await expect(page.getByRole('status')).toHaveText('Project restored.');

  await page.goto('/customers');
  const newName = `${customer.company} Ltd`;
  await customerCard(page, customer).getByLabel(`Rename ${customer.company}`).click();
  await page.getByLabel('New company name').and(page.locator(':visible')).fill(newName);
  await customerCard(page, customer).getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByRole('heading', { name: newName })).toBeVisible();
  await page.getByLabel(`Archive ${newName}`).click();
  await page.getByRole('button', { name: `Yes, archive ${newName}` }).click();
  await expect(page.getByRole('heading', { name: newName })).toHaveCount(0);

  await page.getByText(/^Archived customers/).click();
  await page.getByRole('link', { name: `Delete ${newName}` }).click();
  await expect(page.getByText(project.name)).toBeVisible();
  await page.getByLabel(/to confirm$/).fill(newName);
  await page.getByRole('button', { name: 'Delete customer' }).click();
  await expect(page.getByRole('status')).toHaveText('Customer deleted.');
  expect((await page.goto(project.path))?.status()).toBe(404);
});
