import { readFile } from 'node:fs/promises';
import { type Browser, expect, type Page } from '@playwright/test';
import { SERVER_LOG } from './paths';

const DAY = 86_400_000;

/** The date some days from today, as YYYY-MM-DD in the time zone of the app. */
export const daysFromToday = (days: number) =>
  new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

/** Names of their own, so that tests can run at the same time. */
export function madeUpCustomer() {
  const id = crypto.randomUUID().slice(0, 8);
  return { company: `Company ${id}`, person: `Contact ${id}`, email: `contact-${id}@example.com` };
}

export type Customer = ReturnType<typeof madeUpCustomer>;

const emailsTo = (email: string, log: string) =>
  log.split('Email to ').filter((part) => part.startsWith(`${email}\n`));

/** Waits for an email to this address with this subject, and returns the link in it. */
export async function linkInEmail(email: string, subject: string): Promise<string> {
  let link = '';
  await expect(async () => {
    const texts = emailsTo(email, await readFile(SERVER_LOG, 'utf8'));
    const text = texts.find((part) => part.includes(`Subject: ${subject}\n`));
    link = text?.match(/http:\/\/\S+/)?.[0] ?? '';
    expect(link, `an email with the subject ${subject}`).not.toBe('');
  }).toPass({ timeout: 10_000 });
  return link;
}

async function codeFor(email: string): Promise<string> {
  let code = '';
  await expect(async () => {
    const log = await readFile(SERVER_LOG, 'utf8');
    const codes = emailsTo(email, log).flatMap(
      (text) => text.match(/Your code is (\d{6})/)?.[1] ?? [],
    );
    code = codes.at(-1) ?? '';
    expect(code, `a code for ${email}`).not.toBe('');
  }).toPass({ timeout: 10_000 });
  return code;
}

/** Asks for a code and returns it, without using it. */
export async function askForCode(page: Page, email: string): Promise<string> {
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
  return codeFor(email);
}

/** Signs in, and expects to land on the projects list or on the given page. */
export async function signIn(
  page: Page,
  email: string,
  landing: string | RegExp = '/projects',
): Promise<void> {
  const code = await askForCode(page, email);
  await page.getByLabel('Six-digit code').fill(code);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(landing);
}

/** Opens a second browser window, where nobody is signed in. */
export async function newVisitor(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  return context.newPage();
}

export async function addCustomer(page: Page): Promise<Customer> {
  const customer = madeUpCustomer();
  await page.goto('/customers');
  const form = page.locator('form', {
    has: page.getByRole('heading', { name: 'Add a customer' }),
  });
  await form.getByLabel('Company').fill(customer.company);
  await form.getByLabel('Contact person').fill(customer.person);
  await form.getByLabel('Email address').fill(customer.email);
  await form.getByRole('button', { name: 'Add and invite customer' }).click();
  await expect(page.getByRole('status')).toContainText('Customer added.');
  return customer;
}

interface NewProject {
  start: string;
  /** An empty text is for a project without an end date. */
  days?: number | '';
  company?: string;
}

/** Adds a project with the form, and stays on its page. */
export async function addProject(page: Page, { start, days = 21, company }: NewProject) {
  const name = `Project ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto('/projects');
  await page.getByRole('link', { name: 'New project' }).click();
  await page.getByRole('link', { name: 'Choose Fixed price' }).click();
  await page.getByLabel('Project name').fill(name);
  if (company) await page.getByRole('combobox', { name: 'Customer' }).selectOption(company);
  await page.getByLabel('First day').fill(start);
  await page.getByLabel('Number of days').fill(String(days));
  await page.getByLabel('Short summary').fill('A project for a test.');
  await page.getByRole('button', { name: 'Add project' }).click();
  await expect(page.getByRole('status')).toHaveText('Project added.');
  return { name, path: new URL(page.url()).pathname };
}

/** Opens one of the small "Add" forms on the project page, and returns it. */
export async function openAddForm(page: Page, label: string) {
  await page.getByText(label, { exact: true }).first().click();
  return page.locator('details[open]').filter({ has: page.getByRole('button', { name: label }) });
}

export const customerCard = (page: Page, { company }: Customer) =>
  page.getByRole('article').filter({ has: page.getByRole('heading', { name: company }) });

/** Writes and publishes an update, starting on the project page. */
export async function publishUpdate(page: Page, title: string): Promise<void> {
  await page.getByRole('link', { name: 'Write an update' }).click();
  await page.getByLabel('What changed?').fill(title);
  await page.getByLabel('Tell your customer').fill('A short update.\nIt has two lines.');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('status')).toContainText('Update published.');
}

/** Changes the customer of a project, starting from any page. */
export async function chooseCustomer(page: Page, path: string, company: string): Promise<void> {
  await page.goto(`${path}/edit`);
  await page.getByRole('combobox', { name: 'Customer' }).selectOption(company);
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.getByRole('status')).toHaveText('Project saved.');
}
