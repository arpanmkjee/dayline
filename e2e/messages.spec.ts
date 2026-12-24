import { expect, test } from '@playwright/test';
import {
  addCustomer,
  addProject,
  daysFromToday,
  newVisitor,
  publishUpdate,
  signIn,
} from './helpers';

const VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

test('an update has formatted text, an image and a video', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  await page.getByRole('link', { name: 'Write an update' }).click();
  await page.getByLabel('What changed?').fill('Checkout works');
  const text = page.getByLabel('Tell your customer');
  const preview = page.getByRole('region', { name: 'Your customer sees' });

  await text.fill('Ready');
  await text.selectText();
  await page.getByRole('button', { name: 'Bold' }).click();
  await expect(text).toHaveValue('**Ready**');
  await expect(preview.locator('strong')).toHaveText('Ready');
  await text.fill(`**Ready**\n\nCart\n${VIDEO}`);
  await text.evaluate((field: HTMLTextAreaElement) => field.setSelectionRange(11, 11));
  await page.getByRole('button', { name: 'List' }).click();
  await expect(preview.getByRole('listitem')).toHaveText('Cart');

  // A real picture that is larger than the limit for the longer side.
  const picture = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 3000, height: 1500 });
    canvas.getContext('2d')?.fillRect(0, 0, 3000, 1500);
    return canvas.toDataURL('image/jpeg').split(',')[1] as string;
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: 'Cart page.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(picture, 'base64'),
  });
  await expect(preview.getByRole('img', { name: 'Cart page.jpg' })).toBeVisible();
  await page.getByRole('button', { name: 'Publish and email customer' }).click();
  await expect(page.getByRole('status')).toContainText('Update published.');

  const visitor = await newVisitor(browser);
  await visitor.route(/youtube/, (route) =>
    route.request().url().includes('localhost')
      ? route.fulfill({ status: 404 })
      : route.fulfill({ contentType: 'text/html', body: 'The player' }),
  );
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  const update = visitor.getByRole('article').filter({ hasText: 'Checkout works' });
  await expect(update.locator('ul.prose li')).toHaveText('Cart');
  const image = update.getByRole('img', { name: 'Cart page.jpg' });
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(2000);

  await expect(visitor.locator('iframe')).toHaveCount(0);
  await update.getByRole('link', { name: 'Play video from YouTube' }).click();
  await expect(visitor.frameLocator('iframe').getByText('The player')).toBeVisible();
});

test('a customer pastes a screenshot into a question', async ({ page, browser }) => {
  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  await publishUpdate(page, 'Checkout works');
  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);

  await visitor.getByText('Ask a question', { exact: true }).click();
  const paste = () =>
    visitor.getByLabel('Your question or comment').evaluate(async (field) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 40, height: 20 });
      canvas.getContext('2d')?.fillRect(0, 0, 40, 20);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done));
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([blob as Blob], 'image.png', { type: 'image/png' }));
      field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
    });
  const attached = visitor.getByRole('list', { name: 'Images' }).getByRole('listitem');
  await paste();
  await expect(attached).toHaveCount(1);
  await visitor.getByRole('button', { name: 'Remove image.png' }).click();
  await expect(attached).toHaveCount(0);
  await paste();
  await expect(attached).toHaveCount(1);
  // A picture alone is enough.
  await visitor.getByRole('button', { name: 'Send' }).click();
  const comments = visitor.getByRole('list', { name: 'Comments' });
  await expect(comments.getByRole('img', { name: 'image.png' })).toBeVisible();
  await page.goto(project.path);
  await expect(page.getByRole('img', { name: 'image.png' })).toBeVisible();

  await visitor.getByText('Ask a question', { exact: true }).click();
  await visitor.locator('input[type="file"]').setInputFiles({
    name: 'drawing.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'),
  });
  await expect(visitor.getByRole('alert').first()).toHaveText(
    'Use a PNG, JPEG, GIF or WebP image.',
  );
});
