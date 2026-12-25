import { expect, test } from '@playwright/test';
import { addProject, daysFromToday, openAddForm } from './helpers';

test('today is lit and in view, between the past and the next days', async ({ page }) => {
  await addProject(page, { start: daysFromToday(-13) });
  await expect(page.getByText('Day 14 of 21')).toBeVisible();

  const line = page.getByRole('region', { name: 'Line of days' });
  await expect(line.getByRole('listitem')).toHaveCount(21);
  await expect(line.locator('.line-past')).toHaveCount(13);
  await expect(line.locator('.line-next')).toHaveCount(7);

  const today = line.locator('.line-today');
  await expect(today).toHaveCount(1);
  await expect(today).toContainText('Today');
  await expect(today.locator('.line-dot')).toHaveCSS('background-color', 'rgb(255, 122, 61)');
  await expect(today.locator('.line-dot')).toBeInViewport({ ratio: 1 });
});

test('a picked day shows what happened, without a reload', async ({ page }) => {
  await addProject(page, { start: daysFromToday(-3), days: 10 });
  const form = await openAddForm(page, 'Add a date');
  await form.getByLabel('Name of the date').fill('First demo');
  await form.getByLabel('Date', { exact: true }).fill(daysFromToday(1));
  await form.getByRole('button', { name: 'Add a date' }).click();
  await expect(page.locator('.line-mark')).toHaveText('First demo');

  // Before the script runs, the days are only links.
  await page.waitForLoadState();
  const address = page.url();
  const detail = page.locator('.line-detail');
  await expect(detail).toContainText('Nothing is listed for this day.');
  await page.getByRole('link', { name: /^Day 5 / }).click();
  await expect(detail).toContainText('Day 5');
  await expect(detail).toContainText('First demo.');
  expect(page.url()).toBe(address);
});

test('a finger or the mouse slides along the line', async ({ page }) => {
  await addProject(page, { start: daysFromToday(0), days: 10 });
  // Before the script runs, the days are only links.
  await page.waitForLoadState();
  const days = page.locator('.line-day');
  const middle = async (index: number) => {
    const box = await days.nth(index).boundingBox();
    if (!box) throw new Error('The day is not visible.');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const [from, to] = [await middle(0), await middle(6)];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.line-detail')).toContainText('Day 7');
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('a picked day still works', async ({ page }) => {
    await addProject(page, { start: daysFromToday(0), days: 5 });
    await page.getByRole('link', { name: /^Day 3 / }).click();
    await expect(page.locator('.line-detail')).toContainText('Day 3');
  });
});

test('no day is lit before the start or after the end', async ({ page }) => {
  await addProject(page, { start: daysFromToday(5), days: 10 });
  await expect(page.locator('.position')).toContainText('Starts');
  await expect(page.locator('.line-next')).toHaveCount(10);
  await expect(page.locator('.line-today')).toHaveCount(0);

  await addProject(page, { start: daysFromToday(-30), days: 10 });
  await expect(page.locator('.position')).toHaveText('Day 31, planned 10');
  await expect(page.locator('.line-past')).toHaveCount(10);
  await expect(page.locator('.line-today')).toHaveCount(0);
});

test('moves when the agency changes the dates', async ({ page }) => {
  await addProject(page, { start: daysFromToday(0), days: 5 });
  await expect(page.getByText('Day 1 of 5')).toBeVisible();
  await page.getByRole('link', { name: 'Edit project' }).click();
  await page.getByLabel('First day').fill(daysFromToday(-2));
  await page.getByLabel('Number of days').fill('8');
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.getByText('Day 3 of 8')).toBeVisible();
  await expect(page.locator('.line-day')).toHaveCount(8);
});

test('a long project shows one month, with links to the others', async ({ page }) => {
  const start = daysFromToday(-100);
  await addProject(page, { start, days: '' });
  const nameOf = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  const months = page.getByRole('navigation', { name: 'Months' });
  await expect(page.locator('.position')).toHaveText(nameOf(daysFromToday(0)));
  await expect(page.locator('.line-today')).toHaveCount(1);

  await months.getByRole('link').first().click();
  await expect(page.locator('.line-today')).toHaveCount(0);
  await expect(page.locator('.sun-disk')).toHaveCount(0);
  await expect(months).toBeInViewport();
  await months.locator('.line-month-next').click();
  await expect(page.locator('.line-today a')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('.sun-disk')).toHaveCount(1);
});
