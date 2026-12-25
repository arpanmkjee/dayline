import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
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
  await expect(page.getByText('Draft, hidden from your customer')).toBeVisible();
  await visitor.goto(project.path);
  await expect(visitor.getByRole('heading', { name: project.name })).toBeVisible();
  await expect(visitor.getByText('Checkout works')).toHaveCount(0);
  await expect(visitor.getByRole('heading', { name: 'Updates' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Edit Checkout works' }).click();
  await page.getByRole('button', { name: 'Publish and email customer' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Update published. Your customer gets an email.',
  );

  await visitor.goto('/projects');
  await expect(visitor.getByText('Checkout works')).toBeVisible();
  await visitor.goto(project.path);
  const update = visitor.getByRole('article').filter({ hasText: 'Checkout works' });
  await update.getByText('Ask a question', { exact: true }).click();
  await update.getByLabel('Your question or comment').fill('Can we add a gift note?');
  await update.getByRole('button', { name: 'Send' }).click();
  await expect(update.getByText('Can we add a gift note?')).toBeVisible();
  await expect(update.getByRole('link', { name: 'Edit' })).toHaveCount(0);

  await page.reload();
  await page.getByText('Write an answer', { exact: true }).click();
  await page.getByLabel('Your answer').fill('Yes, before launch.');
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
  const features = visitor.getByRole('region', { name: 'What you get' });
  await expect(features.getByRole('listitem')).toHaveText(['CheckoutDone']);
  await expect(visitor.getByRole('link', { name: 'Shop demo' })).toHaveAttribute(
    'href',
    'https://example.com/shop',
  );
  await expect(visitor.getByRole('combobox')).toHaveCount(0);
  await expect(visitor.getByText('Remove')).toHaveCount(0);
});

test('the customer sees the phases as a roadmap', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  for (const title of ['Design', 'Build']) {
    const form = await openAddForm(page, 'Add a phase');
    await form.getByLabel('Name of the phase').fill(title);
    await form.getByLabel('Planned for').fill(daysFromToday(10));
    await form.getByRole('button', { name: 'Add a phase' }).click();
  }
  for (const [title, phase] of [
    ['Sketches', 'Design'],
    ['Checkout', 'Build'],
  ] as const) {
    const form = await openAddForm(page, 'Add a feature');
    await form.getByLabel('Feature').fill(title);
    await form.getByRole('combobox', { name: 'Phase' }).selectOption(phase);
    await form.getByRole('button', { name: 'Add a feature' }).click();
  }
  await page.getByLabel('Status of Sketches').selectOption('Done');
  await page.getByRole('button', { name: 'Save features' }).click();
  await expect(page.getByRole('status')).toHaveText('Features saved.');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  const roadmap = visitor.getByRole('region', { name: 'Roadmap' });
  await expect(roadmap.getByText('Phase 2 of 2')).toBeVisible();
  await expect(roadmap.getByText('Checkout')).toBeVisible();
  await expect(roadmap.getByText('Sketches')).toBeHidden();
  expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([]);
  // The full part opens, also far below its name.
  const design = roadmap.getByRole('listitem').filter({ hasText: 'Design' });
  const box = await design.boundingBox();
  await design.click({ position: { x: 30, y: (box?.height ?? 0) - 12 } });
  await expect(roadmap.getByText('Sketches')).toBeVisible();
  await expect(roadmap.getByText('Checkout')).toBeHidden();
  expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([]);
});

test('the emails open the update at once, and a comment needs the sign-in', async ({
  page,
  browser,
}) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  const title = `Update for ${customer.company}`;
  await publishUpdate(page, title);

  const visitor = await newVisitor(browser);
  await visitor.goto(await linkInEmail(customer.email, `${project.name}: ${title}`));
  await expect(visitor).toHaveURL(/\/p\/[0-9a-f]{32}#update-/);
  await expect(visitor.getByRole('heading', { name: title })).toBeInViewport();
  await visitor.getByRole('link', { name: 'Sign in to comment' }).click();
  await expect(visitor).toHaveURL('/sign-in');
  await signIn(visitor, customer.email, /#update-/);
  await expect(visitor.getByRole('heading', { name: title })).toBeInViewport();
  await visitor.getByText('Ask a question', { exact: true }).click();
  await visitor.getByLabel('Your question or comment').fill('When can we test it?');
  await visitor.getByRole('button', { name: 'Send' }).click();
  await expect(visitor.getByText('When can we test it?')).toBeVisible();

  const subject = `${project.name}: new comment from ${customer.person}`;
  await page.goto(await linkInEmail('maya@northlight.example', subject));
  await expect(page.getByText('When can we test it?')).toBeInViewport();
});

test('the public link can be copied, replaced and turned off', async ({ page, browser }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const { name } = await addProject(page, { start: daysFromToday(-13) });
  const panel = page.getByRole('region', { name: 'Public link' });
  await panel.getByRole('button', { name: 'Copy link' }).click();
  await expect(panel.getByText('Link copied.')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  const visitor = await newVisitor(browser);
  await visitor.goto(link);
  await expect(visitor.getByRole('heading', { name })).toBeVisible();
  await expect(visitor.getByText('Day 14 of 21')).toBeVisible();

  await panel.getByText('Change the public link').click();
  await panel.getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByRole('status')).toContainText('The public link is off.');
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: 'This link does not work' })).toBeVisible();

  await panel.getByRole('button', { name: 'Turn on the public link' }).click();
  await expect(panel.getByLabel('Public link', { exact: true })).not.toHaveValue(link);
});

test('the customer pays in full or in parts', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  const payment = page.getByRole('region', { name: 'Payment' });
  const add = async (kind: string, name: string) => {
    await payment.getByText('Add a payment').first().click();
    await payment.getByLabel('This link pays').selectOption(kind);
    await payment.getByLabel('What is this payment for?').fill(name);
    await payment.getByRole('textbox', { name: 'Amount' }).fill('$2,400');
    await payment
      .getByLabel('Payment link')
      .fill(`https://pay.example/${name.toLowerCase().replaceAll(' ', '-')}`);
    await payment.getByRole('button', { name: 'Add a payment' }).click();
    await expect(page.getByRole('status')).toHaveText('Payment added.');
  };
  await add('One part', 'First half');
  await add('One part', 'Second half');
  await add('The full amount', 'Whole project');

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  const pay = (name: string) => visitor.getByRole('link', { name: `Open payment page ${name}` });
  await expect(visitor.getByText('Or pay everything at once')).toBeVisible();
  await expect(pay('First half')).toHaveAttribute('href', 'https://pay.example/first-half');
  await expect(pay('Whole project')).toBeVisible();

  await payment.getByRole('button', { name: 'Mark as paid First half' }).click();
  await expect(page.getByRole('status')).toHaveText('Marked as paid.');
  await visitor.reload();
  await expect(visitor.getByText('1 of 2 parts paid')).toBeVisible();
  await expect(pay('First half')).toHaveCount(0);
  await expect(pay('Whole project')).toHaveCount(0);
  await expect(pay('Second half')).toBeVisible();

  await payment.getByText('Remove', { exact: true }).nth(1).click();
  await payment.getByRole('button', { name: 'Yes, remove Second half' }).click();
  await expect(page.getByRole('status')).toHaveText('Payment removed.');
});

test('the customer sees the invoice of a payment, also after it is paid', async ({
  page,
  browser,
}) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  const payment = page.getByRole('region', { name: 'Payment' });
  for (const name of ['First half', 'Second half']) {
    await payment.getByText('Add a payment').first().click();
    await payment.getByLabel('This link pays').selectOption('One part');
    await payment.getByLabel('What is this payment for?').fill(name);
    await payment.getByLabel('Payment link').fill('https://pay.example/');
    await payment.getByRole('button', { name: 'Add a payment' }).click();
    await expect(page.getByRole('status')).toHaveText('Payment added.');
  }
  const save = payment.getByRole('button', { name: 'Save invoice' });

  // The second form on the page works too, and a mistake says what is wrong.
  await payment.getByLabel('Add the invoice for Second half').click();
  const file = payment.getByLabel('PDF, up to 5 MB').last();
  const pdf = { name: 'Invoice.pdf', mimeType: 'application/pdf' };
  await file.setInputFiles({ ...pdf, buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await save.last().click();
  await expect(payment.getByText('This file is too large. The limit is 5 MB.')).toBeVisible();
  await file.setInputFiles({ ...pdf, buffer: Buffer.from('%PDF-1.4') });
  await payment.getByLabel('Invoice number').last().fill('2027-021');
  await save.last().click();
  await expect(page.getByRole('status')).toContainText('Invoice saved.');

  await payment.getByLabel('Add the invoice for First half').click();
  await payment.getByLabel('Or a link to the invoice').first().fill('https://books.example/14');
  await save.first().click();
  await expect(page.getByRole('status')).toContainText('Invoice saved.');
  await payment.getByRole('button', { name: 'Mark as paid Second half' }).click();
  await expect(page.getByRole('status')).toHaveText('Marked as paid.');

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  await expect(visitor.getByRole('link', { name: 'Invoice First half' })).toHaveAttribute(
    'href',
    'https://books.example/14',
  );
  const link = visitor.getByRole('link', { name: 'Invoice 2027-021 Second half' });
  const opened = await visitor.request.get((await link.getAttribute('href')) ?? '');
  expect(opened.headers()['content-type']).toBe('application/pdf');
  expect(await opened.text()).toBe('%PDF-1.4');
});

test('the agency uploads files, and the customer opens and downloads them', async ({
  page,
  browser,
}) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  const upload = async (name: string, buffer: Buffer) => {
    await page.getByText('Upload a file').click();
    await page.getByLabel('File, up to 20 MB').setInputFiles({ name, mimeType: '', buffer });
    await page.getByRole('button', { name: 'Upload file' }).click();
  };
  await upload('Too large.zip', Buffer.alloc(20 * 1024 * 1024 + 1));
  await expect(page.getByText('This file is too large. The limit is 20 MB.')).toBeVisible();
  await page.reload();
  const large = Buffer.alloc(20 * 1024 * 1024, 'dayline');
  await upload('Photos für Lina.zip', large);
  await expect(page.getByRole('status')).toHaveText('File uploaded.');
  await upload('Offer.pdf', Buffer.from('%PDF-1.4'));
  await expect(page.getByRole('link', { name: 'Offer.pdf (opens in a new tab)' })).toBeVisible();

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  await expect(visitor.getByText('Upload a file')).toHaveCount(0);
  const [download] = await Promise.all([
    visitor.waitForEvent('download'),
    visitor.getByRole('link', { name: 'Download Photos für Lina.zip' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('Photos für Lina.zip');
  expect(large.equals(await readFile(await download.path()))).toBe(true);

  const link = visitor.getByRole('link', { name: 'Offer.pdf (opens in a new tab)' });
  const preview = await visitor.request.get((await link.getAttribute('href')) ?? '');
  expect(preview.headers()['content-type']).toBe('application/pdf');

  await page.getByLabel('Remove Offer.pdf').click();
  await page.getByRole('button', { name: 'Yes, remove Offer.pdf' }).click();
  await expect(page.getByRole('status')).toHaveText('File removed.');
  await visitor.reload();
  await expect(visitor.getByText('Offer.pdf')).toHaveCount(0);
});
