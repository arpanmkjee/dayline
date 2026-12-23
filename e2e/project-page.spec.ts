import { expect, test } from '@playwright/test';
import {
  addCustomer,
  addProject,
  daysFromToday,
  linkInEmail,
  newVisitor,
  openAddForm,
  publishUpdate,
  signIn,
} from './helpers';

test('the agency publishes an update, and the customer gets an answer', async ({
  page,
  browser,
}) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(-2), company: customer.company });
  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);

  // A draft stays hidden from the customer.
  await page.getByRole('link', { name: 'Write an update' }).click();
  await expect(page.getByText(`${customer.person} gets an email with a link`)).toBeVisible();
  await page.getByLabel('What changed?').fill('Checkout works');
  await page.getByLabel('Tell your customer').fill('You can place a test order.');
  const preview = page.getByRole('region', { name: 'Your customer sees' });
  await expect(preview.getByRole('heading', { name: 'Checkout works' })).toBeVisible();
  await expect(preview).toContainText('You can place a test order.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft, only you see it')).toBeVisible();
  await visitor.goto(project.path);
  await expect(visitor.getByText('There are no updates yet.')).toBeVisible();

  await page.getByRole('link', { name: 'Edit Checkout works' }).click();
  await page.getByRole('button', { name: 'Publish and email customer' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Update published. Your customer gets an email.',
  );

  await visitor.goto('/projects');
  await expect(visitor.getByText('Checkout works')).toBeVisible();
  await visitor.goto(project.path);
  const update = visitor.getByRole('article').filter({ hasText: 'Checkout works' });
  await update.getByLabel('Ask a question or add a comment').fill('Can we add a gift note?');
  await update.getByRole('button', { name: 'Send' }).click();
  await expect(update.getByText('Can we add a gift note?')).toBeVisible();
  await expect(update.getByRole('link', { name: 'Edit' })).toHaveCount(0);

  await page.reload();
  await page.getByLabel('Write an answer').fill('Yes, before launch.');
  await page.getByRole('button', { name: 'Send' }).click();
  await visitor.reload();
  await expect(update.getByRole('listitem')).toHaveCount(2);
  await expect(update.getByRole('listitem').last()).toContainText('Yes, before launch.');
});

test('an update can be edited and deleted', async ({ page }) => {
  await addProject(page, { start: daysFromToday(0) });
  await publishUpdate(page, 'Wrong title');
  await page.getByRole('link', { name: 'Edit Wrong title' }).click();
  await page.getByLabel('What changed?').fill('Right title');
  await page.getByRole('button', { name: 'Save update' }).click();
  await page.getByRole('link', { name: 'Edit Right title' }).click();
  await page.getByText('Delete this update').click();
  await page.getByRole('button', { name: 'Yes, delete the update' }).click();
  await expect(page.getByRole('status')).toHaveText('Update deleted.');
  await expect(page.getByText('There are no updates yet.')).toBeVisible();
});

test('the agency changes features and links, and the customer sees them', async ({
  page,
  browser,
}) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  for (const title of ['Checkout', 'Gift notes']) {
    const form = await openAddForm(page, 'Add a feature');
    await form.getByLabel('Feature').fill(title);
    await form.getByRole('button', { name: 'Add a feature' }).click();
    await expect(page.getByLabel(`Status of ${title}`)).toHaveValue('planned');
  }
  await page.getByLabel('Status of Checkout').selectOption('Done');
  await page.getByLabel('Status of Gift notes').selectOption('Remove');
  await page.getByRole('button', { name: 'Save features' }).click();
  await expect(page.getByRole('status')).toHaveText('Features saved.');

  const links = await openAddForm(page, 'Add a link');
  await links.getByRole('combobox', { name: 'Kind' }).selectOption('Demo');
  await links.getByLabel('Name of the link').fill('Shop demo');
  await links.getByLabel('Link, starting with').fill('https://example.com/shop');
  await links.getByRole('button', { name: 'Add a link' }).click();
  await expect(page.getByRole('status')).toHaveText('Link added.');

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  const features = visitor.getByRole('region', { name: 'Features' });
  await expect(features.getByRole('listitem')).toHaveText(['CheckoutDone']);
  await expect(visitor.getByRole('link', { name: 'Shop demo' })).toHaveAttribute(
    'href',
    'https://example.com/shop',
  );
  await expect(visitor.getByRole('combobox')).toHaveCount(0);
  await expect(visitor.getByText('Remove')).toHaveCount(0);
});

test('the emails lead to the update, also through the sign-in', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  const title = `Update for ${customer.company}`;
  await publishUpdate(page, title);

  const visitor = await newVisitor(browser);
  await visitor.goto(await linkInEmail(customer.email, `${project.name}: ${title}`));
  await expect(visitor).toHaveURL('/sign-in');
  await signIn(visitor, customer.email, /#update-/);
  await expect(visitor.getByRole('heading', { name: title })).toBeInViewport();
  await visitor.getByLabel('Ask a question').fill('When can we test it?');
  await visitor.getByRole('button', { name: 'Send' }).click();
  await expect(visitor.getByText('When can we test it?')).toBeVisible();

  const subject = `${project.name}: new comment from ${customer.person}`;
  await page.goto(await linkInEmail('maya@northlight.example', subject));
  await expect(page.getByText('When can we test it?')).toBeInViewport();
});

test('the agency adds and removes a payment link', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  await page.getByText('Add a payment link').click();
  await page.getByLabel('What is this payment for?').fill('First half');
  await page.getByLabel('Payment link', { exact: true }).fill('https://pay.example/first');
  await page.getByRole('button', { name: 'Save payment link' }).click();
  await expect(page.getByRole('status')).toHaveText('Payment link saved.');

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  await expect(visitor.getByRole('link', { name: 'Open payment page' })).toHaveAttribute(
    'href',
    'https://pay.example/first',
  );

  await page.getByText('Change the payment link').click();
  await page.getByLabel('What is this payment for?').fill('');
  await page.getByLabel('Payment link', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Save payment link' }).click();
  await expect(page.getByRole('status')).toHaveText('Payment link removed.');
  await visitor.reload();
  await expect(visitor.getByRole('link', { name: 'Open payment page' })).toHaveCount(0);
});
