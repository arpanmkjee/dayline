import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listRequests } from '../src/requests/repository';
import {
  addCustomer,
  addProject,
  type Browser,
  catchEmails,
  ORIGIN,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';

describe('what the agency needs from the customer', () => {
  let mail: ReturnType<typeof catchEmails>;
  let owner: Browser;
  let lina: Browser;
  let project: string;
  let path: string;

  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  const ask = (title: string, neededBy = '') => owner.post(`${path}/requests`, { title, neededBy });

  beforeEach(async () => {
    mail = catchEmails();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-19T12:00:00Z') });
    project = await addProject('Online shop', await addCustomer('Fern & Fold', LINA));
    path = `/projects/${project}`;
    owner = await signInOwner();
    lina = await signInPerson(LINA);
  });

  it('is on the page and on the list, the most urgent first', async () => {
    expect(await html(lina)).toContain('Nothing now');
    await ask('Product texts');
    await ask('Final logo', '2027-01-18');
    const page = await html(lina);
    expect(page).toContain('We need 2 things from you.');
    expect(page).toContain('<strong class="date-late">Needed by Mon, Jan 18</strong>');
    expect(page.indexOf('Final logo')).toBeLessThan(page.indexOf('Product texts'));
    expect(page).not.toContain('/requests');
    expect(await html(lina, '/projects')).toContain('Waiting for you: 2');
    expect(await html(owner, '/projects')).toContain('Waiting for your customer: 2');
  });

  it('goes away for the customer when everything is there', async () => {
    await ask('Final logo');
    const address = `${path}/requests/${(await listRequests(env.DB, project))[0]?.id}`;
    await owner.post(`${address}/received`, { received: 'yes' });
    expect(await html(lina)).toContain('We need nothing from you.');
    expect(await html(lina)).toContain('Already received (1)');
    expect(await html(lina, '/projects')).not.toContain('Waiting for you');
    expect(await html(owner)).toContain('Received Tue, Jan 19');
    await owner.post(`${address}/received`, { received: 'no' });
    expect(await html(lina)).toContain('Final logo');
    await owner.post(`${address}/remove`);
    expect(await listRequests(env.DB, project)).toEqual([]);
  });

  it('gives one email for a list that is typed in one go', async () => {
    await ask('Final logo', '2027-01-22');
    await ask('Product texts');
    expect(mail.emails).toHaveLength(1);
    expect(mail.emails[0]?.to).toBe(LINA);
    expect(mail.emails[0]?.text).toContain('Final logo (needed by Fri, Jan 22)');
    expect(mail.emails[0]?.text).toMatch(new RegExp(`${ORIGIN}/p/[0-9a-f]{32}\n`));
    vi.setSystemTime(Date.now() + 11 * 60_000);
    await ask('Domain password');
    expect(mail.emails).toHaveLength(2);
  });

  it.each([
    ['', '', 'Enter what you need.'],
    ['Final logo', '2027-02-30', 'Enter a date.'],
  ])('refuses "%s" by "%s"', async (title, neededBy, message) => {
    const response = await ask(title, neededBy);
    expect(response.status).toBe(422);
    expect(await response.text()).toContain(message);
    expect(await listRequests(env.DB, project)).toEqual([]);
  });
});
