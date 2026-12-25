import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readPlan } from '../src/plan/repository';
import { sendSummaries } from '../src/summary/weekly';
import {
  addCustomer,
  addProject,
  Browser,
  catchEmails,
  fillProject,
  signInMember,
  signInOwner,
  signInPerson,
} from './helpers';

const LINA = 'lina@fernfold.test';

describe('the simple page', () => {
  let mail: ReturnType<typeof catchEmails>;
  let owner: Browser;
  let lina: Browser;
  let fern: string;
  let project: string;
  let path: string;

  const html = async (browser: Browser, address = path) => (await browser.get(address)).text();
  const publicLink = async () =>
    `/p/${await env.DB.prepare('SELECT share_token FROM projects').first('share_token')}`;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-19T12:00:00Z') });
    mail = catchEmails();
    fern = await addCustomer('Fern & Fold', LINA);
    project = await addProject('Online shop', fern);
    path = `/projects/${project}`;
    owner = await signInOwner();
    lina = await signInPerson(LINA);
    mail.emails.length = 0;
  });

  describe('without data', () => {
    const PARTS = ['id="features"', 'id="dates"', 'Demos', 'Documents', 'id="updates"'];

    it('hides each part from the customer and the visitor, and not from the agency', async () => {
      for (const page of [await html(lina), await html(new Browser(), await publicLink())]) {
        for (const part of [...PARTS, 'id="payment"', 'id="approved"', 'There are no']) {
          expect(page).not.toContain(part);
        }
        expect(page).toContain('Nothing now');
        expect(page).toContain('About this project');
      }
      const page = await html(owner);
      for (const part of [...PARTS, 'id="payment"']) expect(page).toContain(part);
      expect(page).toContain('Your customer does not see this part yet.');
    });

    it('shows a part as soon as it has something', async () => {
      await owner.post(`${path}/links`, {
        title: 'Shop demo',
        kind: 'demo',
        url: 'https://example.com/',
      });
      expect(await html(lina)).toContain('<h2>Demos</h2>');
      expect(await html(lina)).not.toContain('<h2>Documents</h2>');
      await fillProject(project);
      const page = await html(lina);
      // This project has a phase, so the features are in the roadmap.
      for (const part of [...PARTS.slice(1), 'id="roadmap"', 'id="payment"']) {
        expect(page).toContain(part);
      }
    });

    it('still shows the agreed hours before the first update', async () => {
      await env.DB.prepare('UPDATE projects SET show_hours = 1, agreed_hours = 20').run();
      expect(await html(lina)).toContain('0 of 20 hours used');
    });
  });

  it('shows the text of a day only after somebody picked it', async () => {
    expect(await html(lina)).toContain('<p class="line-detail" hidden="">');
    expect(await html(lina, `${path}?day=3`)).toContain('<p class="line-detail"><strong>Day 3');
  });

  it('names the people only when there is more than one', async () => {
    expect(await html(lina)).not.toContain('Working on this project');
    await signInMember('sam@northlight.test', project);
    expect(await html(lina)).toContain('Working on this project');
  });

  it('has the sign-out in the settings too', async () => {
    expect((await html(lina, '/settings')).match(/action="\/sign-out"/g)).toHaveLength(2);
  });

  describe('a payment that the agency asks for', () => {
    let address: string;

    const pay = (label: string, kind = 'part') =>
      owner.post(`${path}/payments`, {
        kind,
        label,
        amount: '$2,400',
        url: 'https://pay.example/',
      });
    const idOf = async (label: string) =>
      (await readPlan(env.DB, project)).payments.find((item) => item.label === label)?.id;

    beforeEach(async () => {
      await pay('Second half');
      address = `${path}/payments/${await idOf('Second half')}`;
    });

    it('moves to the top of the page, and the customer gets an email without the amount', async () => {
      expect(await html(lina)).toContain('We need nothing from you.');
      await owner.post(`${address}/asked`, { asked: 'yes' });
      expect(await html(lina)).toContain('We need one thing from you: Payment: Second half.');
      expect(await html(lina, '/projects')).toContain('Waiting for you: 1');
      expect(mail.emails.map(({ to }) => to)).toEqual([LINA]);
      expect(mail.emails[0]?.text).toContain('Payment: Second half');
      expect(mail.emails[0]?.text).not.toContain('2,400');
      // A second click sends nothing.
      await owner.post(`${address}/asked`, { asked: 'yes' });
      expect(mail.emails).toHaveLength(1);
    });

    it('goes away when it is paid, or when the agency stops asking', async () => {
      await owner.post(`${address}/asked`, { asked: 'yes' });
      await owner.post(`${address}/status`, { status: 'paid' });
      expect(await html(lina)).toContain('Nothing now');
      expect(await html(lina, '/projects')).not.toContain('Waiting for you');
      await owner.post(`${address}/status`, { status: 'due' });
      expect(await html(lina)).not.toContain('Nothing now');
      await owner.post(`${address}/asked`, { asked: 'no' });
      expect(await html(lina)).toContain('Nothing now');
    });

    it('is not needed when the customer already paid the full amount', async () => {
      await pay('Everything', 'full');
      await owner.post(`${address}/asked`, { asked: 'yes' });
      await owner.post(`${path}/payments/${await idOf('Everything')}/status`, { status: 'paid' });
      expect(await html(lina)).toContain('Nothing now');
      expect(await html(lina, '/projects')).not.toContain('Waiting for you');
    });

    it('tells a visitor no name and no amount, and the team nothing', async () => {
      const sam = await signInMember('sam@northlight.test', project);
      await owner.post(`${address}/asked`, { asked: 'yes' });
      const page = await html(new Browser(), await publicLink());
      expect(page).toContain('We need one thing from you: Payment.');
      expect(page).toContain('Open with my email');
      for (const secret of ['Second half', '2,400', 'pay.example']) {
        expect(page).not.toContain(secret);
        expect(await html(sam)).not.toContain(secret);
      }
      expect(await html(sam)).toContain('We need nothing from you.');
      expect(await html(sam, '/projects')).not.toContain('Waiting for your customer');
      expect(await html(owner, '/projects')).toContain('Waiting for your customer: 1');
    });

    it('is in the weekly summary', async () => {
      // The sign-in saves the address of the app.
      const browser = new Browser();
      await browser.post('/sign-in', { email: env.OWNER_EMAIL });
      await browser.post('/sign-in/code', { code: mail.lastCode() });
      await lina.post('/settings', { language: 'en', weekly: 'on' });
      await owner.post(`${address}/asked`, { asked: 'yes' });
      mail.emails.length = 0;
      vi.setSystemTime(Date.parse('2027-01-25T09:17:00Z'));
      await sendSummaries(env);
      expect(mail.emails[0]?.text).toContain('Waiting for you:\n- Payment: Second half');
    });
  });

  describe('an invitation', () => {
    const inviteAgain = async () => {
      const id = await env.DB.prepare('SELECT user_id FROM memberships').first('user_id');
      await owner.post(`/customers/${fern}/people/${id}/invite`);
      return mail.emails.at(-1)?.text ?? '';
    };

    it('opens the only project at once', async () => {
      const text = await inviteAgain();
      expect(text).toContain(await publicLink());
      expect(text).toContain('Anyone who has the link in this email can read the project.');
      expect(text).toContain(LINA);
    });

    it('leads to the sign-in when there are more projects, or no public link', async () => {
      await env.DB.prepare('UPDATE projects SET share_token = NULL').run();
      expect(await inviteAgain()).toMatch(/\/projects\n/);
      await addProject('Newsletter', fern);
      expect(await inviteAgain()).toMatch(/\/projects\n/);
    });
  });
});
