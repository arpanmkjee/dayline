import { expect, test } from '@playwright/test';
import {
  addCustomer,
  addProject,
  daysFromToday,
  newVisitor,
  publishUpdate,
  signIn,
} from './helpers';

test('a team member works on a chosen project, and the customer sees who wrote', async ({
  page,
  browser,
}) => {
  const id = crypto.randomUUID().slice(0, 8);
  const member = { name: `Member ${id}`, email: `member-${id}@example.com` };
  await page.goto('/projects');
  await page.getByRole('link', { name: 'Team', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill(member.name);
  await page.getByLabel('Email address').fill(member.email);
  await page.getByRole('button', { name: 'Add and invite' }).click();
  await expect(page.getByRole('status')).toContainText('Team member added.');

  const customer = await addCustomer(page);
  const project = await addProject(page, { start: daysFromToday(0), company: customer.company });
  const hidden = await addProject(page, { start: daysFromToday(0) });
  await page.goto(project.path);
  await page.getByLabel(member.name).check();
  await page.getByRole('button', { name: 'Save team' }).click();
  await expect(page.getByRole('status')).toHaveText('Team saved.');

  const worker = await newVisitor(browser);
  await signIn(worker, member.email);
  await expect(worker.getByRole('article')).toHaveCount(1);
  await expect(worker.getByRole('link', { name: 'Customers' })).toHaveCount(0);
  expect((await worker.goto(hidden.path))?.status()).toBe(404);
  await worker.goto(project.path);
  await expect(worker.getByRole('link', { name: 'Edit project' })).toHaveCount(0);
  await publishUpdate(worker, 'Checkout works');

  const visitor = await newVisitor(browser);
  await signIn(visitor, customer.email);
  await visitor.goto(project.path);
  await expect(visitor.getByText(`by ${member.name}`)).toBeVisible();
  await expect(visitor.getByText('Working on this project:')).toContainText(member.name);

  await page.goto('/team');
  await page.getByLabel(`Remove ${member.name}`).click();
  await page.getByRole('button', { name: `Yes, remove ${member.name}` }).click();
  await expect(page.getByRole('status')).toContainText('Team member removed.');
  await worker.goto('/projects');
  await expect(worker).toHaveURL('/sign-in');
});
