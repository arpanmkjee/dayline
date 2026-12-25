import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { listTypes } from '../src/types/repository';
import { DAYLINE_TYPES, describeType } from '../src/types/types';
import { addProject, type Browser, catchEmails, count, signInOwner } from './helpers';

const typeCalled = (name: string) => {
  const type = DAYLINE_TYPES.find((item) => item.name === name);
  if (!type) throw new Error(`No type ${name}`);
  return type;
};

describe('the types of projects', () => {
  let owner: Browser;
  let path: string;

  const html = async (address: string) => (await owner.get(address)).text();
  const isOn = (page: string, name: string) =>
    new RegExp(`name="${name}" value="on" checked`).test(page);
  const save = (typeName: string) => owner.post(`${path}/type`, { typeName });

  beforeEach(async () => {
    catchEmails();
    owner = await signInOwner();
    path = `/projects/${await addProject('Shop care')}`;
  });

  it('say in words what they set', () => {
    expect(describeType(typeCalled('Fixed price'))).toBe('21 days. For an agreed scope and price.');
    expect(describeType(typeCalled('Hourly'))).toBe(
      '21 days. Shows the hours for the full project.',
    );
    expect(describeType(typeCalled('Monthly support'))).toBe(
      'No end date. Shows the hours for each month. Your customer can report problems.',
    );
  });

  it('come first, and fill in the form', async () => {
    const choice = await html('/projects/new');
    for (const { name } of DAYLINE_TYPES) expect(choice).toContain(name);
    expect(choice).not.toContain('name="summary"');

    const fixed = await html('/projects/new?type=fixed');
    expect(fixed).toMatch(/name="days"[^>]*value="21"/);
    expect(isOn(fixed, 'showHours')).toBe(false);
    expect(isOn(fixed, 'showProblems')).toBe(false);

    const support = await html('/projects/new?type=support');
    expect(support).toMatch(/name="days"[^>]*value=""/);
    expect(support).toContain('<option value="month" selected');
    expect(isOn(support, 'showHours')).toBe(true);
    expect(isOn(support, 'showProblems')).toBe(true);

    expect(await html('/projects/new?type=long')).toMatch(/name="days"[^>]*value="120"/);
    expect(await html('/projects/new?type=nothing')).toContain('What kind of project is it?');
  });

  it('can be saved from a project, without its name, words or links', async () => {
    await env.DB.prepare(
      `UPDATE projects SET day_count = NULL, show_hours = 1, agreed_hours = 7.5, hours_monthly = 1,
         show_problems = 1, email_text = 1, remind_after = 7, summary = 'Secret summary',
         repository = 'northlight/shop'`,
    ).run();
    expect((await save('Care plan')).headers.get('Location')).toBe(
      '/projects/new?notice=type-saved',
    );
    const [type] = await listTypes(env.DB);
    expect(await html('/projects/new')).toContain('the hours, 7.5 agreed, for each month');
    const form = await html(`/projects/new?type=${type?.id}`);
    expect(form).toContain('Care plan');
    expect(form).toMatch(/name="agreedHours"[^>]*value="7.5"/);
    for (const box of ['showHours', 'showProblems', 'emailText'])
      expect(isOn(form, box)).toBe(true);
    expect(form).toContain('<option value="7" selected');
    expect(form).not.toContain('Secret summary');
    expect(form).not.toContain('northlight/shop');
  });

  it('replace a type with the same name, and never one of Dayline', async () => {
    await save('Care plan');
    await env.DB.prepare('UPDATE projects SET day_count = 30').run();
    await save('care PLAN');
    expect(await listTypes(env.DB)).toMatchObject([
      { name: 'care PLAN', settings: { dayCount: 30 } },
    ]);
    for (const name of ['', 'hourly', 'a'.repeat(41)]) {
      const answer = await save(name);
      expect(answer.status).toBe(422);
      expect(await answer.text()).toContain('aria-invalid="true"');
    }
    expect(await count('project_types')).toBe(1);
  });

  it('go away without a change to the projects', async () => {
    await save('Care plan');
    const [type] = await listTypes(env.DB);
    const remove = `/project-types/${type?.id}/remove`;
    expect((await owner.post(remove)).headers.get('Location')).toContain('type-removed');
    expect((await owner.post(remove)).status).toBe(404);
    expect((await owner.get(path)).status).toBe(200);
  });
});
