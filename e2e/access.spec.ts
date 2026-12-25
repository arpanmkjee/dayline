import { expect, test } from '@playwright/test';
import {
  addCustomer,
  addProject,
  askForCode,
  chooseCustomer,
  customerCard,
  daysFromToday,
  newVisitor,
  signIn,
} from './helpers';

test('a customer sees only the project that the agency opens', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const theirs = await addProject(page, { start: daysFromToday(-13), company: customer.company });
  const hidden = await addProject(page, { start: daysFromToday(0) });

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await expect(visitor.getByRole('article')).toHaveCount(1);
  await visitor.getByRole('link', { name: `Open project ${theirs.name}` }).click();
  await expect(visitor.getByRole('heading', { name: theirs.name })).toBeVisible();
  await expect(visitor.getByText('Day 14 of 21')).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'Edit project' })).toHaveCount(0);
  await expect(visitor.getByRole('link', { name: 'Customers' })).toHaveCount(0);

  for (const path of [hidden.path, `${theirs.path}/edit`, '/customers', '/projects/new']) {
    await visitor.goto(path);
    await expect(visitor.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  }

  // The agency gives the second project to this customer, and takes the first one away.
  await chooseCustomer(page, hidden.path, customer.company);
  await chooseCustomer(page, theirs.path, 'No customer yet');
  await page.goto('/customers');
  await expect(customerCard(page, customer).locator('.plain-list a')).toHaveText([hidden.name]);

  await visitor.goto('/projects');
  await expect(visitor.getByRole('heading', { name: hidden.name })).toBeVisible();
  await expect(visitor.getByRole('heading', { name: theirs.name })).toHaveCount(0);
  await visitor.goto(theirs.path);
  await expect(visitor.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('a person can be added, and loses access when removed', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const card = customerCard(page, customer);
  const second = { name: 'Second Person', email: `second-${customer.email}` };
  await card.getByText('Add a person').click();
  await card.getByLabel('Name', { exact: true }).fill(second.name);
  await card.getByLabel('Email address').fill(second.email);
  await card.getByRole('button', { name: 'Add and invite person' }).click();
  await expect(page.getByRole('status')).toContainText('Person added.');

  const visitor = await newVisitor(browser);
  await signIn(visitor, second.email);

  await customerCard(page, customer).getByLabel(`Remove ${second.name}`).click();
  await page.getByRole('button', { name: `Yes, remove ${second.name}` }).click();
  await expect(page.getByRole('status')).toContainText('Person removed.');
  await expect(customerCard(page, customer).getByText(second.email)).toHaveCount(0);

  await visitor.goto('/projects');
  await expect(visitor).toHaveURL('/sign-in');
});

test('a wrong code shows an error, and signing out ends the session', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const visitor = await newVisitor(browser);
  const code = await askForCode(visitor, customer.email);
  const field = visitor.getByLabel('Six-digit code');

  await field.fill(code === '000000' ? '000001' : '000000');
  await visitor.getByRole('button', { name: 'Sign in' }).click();
  await expect(visitor.getByText('This code did not work.')).toBeVisible();

  await field.fill(code);
  await field.press('Enter');
  await expect(visitor.getByText('There are no projects here yet.')).toBeVisible();

  // On a phone, the button is on the settings page and not at the top.
  await visitor.goto('/settings');
  await visitor.getByRole('button', { name: 'Sign out' }).click();
  await expect(visitor).toHaveURL('/sign-in');
  await visitor.goto('/projects');
  await expect(visitor).toHaveURL('/sign-in');
});

test('a person at two companies sees the projects of both', async ({ page, browser }) => {
  const first = await addCustomer(page);
  const second = await addCustomer(page);
  const firstProject = await addProject(page, { start: daysFromToday(0), company: first.company });
  const secondProject = await addProject(page, {
    start: daysFromToday(0),
    company: second.company,
  });
  await page.goto('/customers');
  const card = customerCard(page, second);
  await card.getByText('Add a person').click();
  await card.getByLabel('Name', { exact: true }).fill(first.person);
  await card.getByLabel('Email address').fill(first.email);
  await card.getByRole('button', { name: 'Add and invite person' }).click();
  await expect(page.getByRole('status')).toContainText('a member of this company too');

  const visitor = await newVisitor(browser);
  await signIn(visitor, first.email);
  await expect(visitor.getByRole('article')).toHaveCount(2);
  for (const [project, { company }] of [
    [firstProject, first],
    [secondProject, second],
  ] as const) {
    const card = visitor.getByRole('article').filter({ hasText: project.name });
    await expect(card).toContainText(company);
  }
});

test('an email address of the agency shows an error and keeps the text', async ({ page }) => {
  await page.goto('/customers');
  await page.getByLabel('Company', { exact: true }).fill('Another company');
  await page.getByLabel('Contact person').fill('Another person');
  await page.getByLabel('Email address').last().fill('maya@northlight.example');
  await page.getByRole('button', { name: 'Add and invite customer' }).click();
  await expect(page.getByText('This email address belongs to the agency.')).toBeVisible();
  await expect(page.getByLabel('Company', { exact: true })).toHaveValue('Another company');
});
