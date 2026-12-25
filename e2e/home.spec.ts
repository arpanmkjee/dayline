import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { newVisitor } from './helpers';

// There is only one home page, so one browser changes it, step by step.
test.describe.configure({ mode: 'serial' });
test.skip(({ isMobile }) => isMobile, 'The test sets the size of a phone itself.');

/** A picture of one pixel. */
const PICTURE = {
  name: 'me.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
};

async function open(page: Page, part: string) {
  await page.goto('/home');
  await page.locator('summary').filter({ hasText: part }).first().click();
}

async function check(page: Page, address: string) {
  await expect(page.locator('h1')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations, address).toEqual([]);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, address).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
}

test('the owner fills in the home page, and a visitor reads it', async ({ page, browser }) => {
  const saved = () => expect(page.getByRole('status')).toHaveText('Saved.');

  await open(page, 'About you');
  await page.getByLabel('Title', { exact: false }).first().fill('Shops that open on time.');
  await page.getByLabel('Who you are, in one or two sentences').fill('I am Maya Rao.');
  await page.locator('#about').getByRole('button', { name: 'Save' }).click();
  await saved();
  await page.getByLabel('Add a photo or logo').setInputFiles(PICTURE);
  await page.locator('#about').getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByLabel('Change the photo or logo')).toBeVisible();

  await open(page, 'Contact, languages');
  await page.getByLabel('Email address or link for new clients').fill('maya@northlight.example');
  await page.getByLabel(/^Languages that you speak/).fill('English, Portuguese');
  await page.getByLabel('City').fill('Lisbon');
  await page.getByLabel('You work from').fill('09:00');
  await page.getByLabel('to', { exact: true }).fill('17:00');
  await page.locator('#contact').getByRole('button', { name: 'Save' }).click();
  await saved();

  await open(page, 'Projects');
  const work = page.locator('#item-new');
  await work.locator('summary').click();
  await work.getByLabel('Title for visitors').fill('A plant shop');
  await work.getByLabel('What you did, in one or two sentences').fill('I designed the shop.');
  await work.getByRole('button', { name: 'Save' }).click();
  await saved();

  await open(page, 'Services and skills');
  await page.getByLabel('Service', { exact: true }).first().fill('Shop design');
  await page.locator('#services').getByRole('button', { name: 'Save' }).click();
  await saved();

  await open(page, 'Experience');
  await page.getByLabel('Year', { exact: true }).last().waitFor();
  const steps = page.locator('#experience');
  await steps.getByLabel('Year').first().fill('2014');
  await steps.getByLabel('What you did').first().fill('Designer');
  await steps.getByRole('button', { name: 'Save' }).click();
  await saved();

  await open(page, 'Standard offers');
  const offer = page.locator('#item-new-offer');
  await offer.locator('summary').click();
  await offer.getByLabel('Name').fill('Shop check');
  await offer.getByLabel(/^What is included/).fill('A test on a phone\nA list');
  await offer.getByLabel(/^Days/).fill('5');
  await check(page, 'the settings');
  await offer.getByRole('button', { name: 'Save' }).click();
  await saved();

  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByRole('status')).toContainText('Everyone can see it.');

  const visitor = await newVisitor(browser);
  const errors: string[] = [];
  visitor.on('pageerror', (error) => errors.push(error.message));
  visitor.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await visitor.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [1280, 390]) {
    await visitor.setViewportSize({ width, height: 850 });
    for (const language of ['en', 'de', 'ar']) {
      await visitor.goto(`/?language=${language}`);
      await check(visitor, `${language} at ${width}`);
    }
  }
  await visitor.goto('/');
  // The visitor and the freelancer are in the same time zone here.
  await expect(visitor.getByText('We work at the same time.')).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'Ask about this: Shop check' })).toHaveAttribute(
    'href',
    'mailto:maya@northlight.example?subject=Shop%20check',
  );
  await visitor.getByRole('link', { name: 'Client sign-in' }).click();
  await expect(visitor).toHaveURL('/sign-in');
  expect(errors).toEqual([]);
});

test('a project starts from a standard offer', async ({ page }) => {
  await page.goto('/projects/new');
  await page.getByRole('link', { name: 'Shop check' }).click();
  await expect(page.getByLabel('Number of days')).toHaveValue('5');
  await page.getByLabel('Short summary').fill('A check.');
  await page.getByRole('button', { name: 'Add project' }).click();
  await expect(page.getByRole('status')).toHaveText('Project added.');
  await expect(page.getByText('A test on a phone')).toBeVisible();

  await page.goto('/home');
  await page.getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByRole('status')).toContainText('Only you can see it.');
});
