import { type Context, Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppEnv } from '../env';
import { emptyTrash } from '../files/trash';
import { readFields } from '../lib/form';
import { ID } from '../lib/id';
import { todayIn } from '../projects/days';
import { DeletePage, WRONG_NAME } from '../ui/delete-page';
import { Page } from '../ui/layout';
import { type NoticeKey, readNotice } from '../ui/notices';
import { type Markup, render } from '../ui/render';
import { CUSTOMER_FIELDS, PERSON_FIELDS, parseCompany, parseCustomer, parsePerson } from './form';
import { type Invitation, invite } from './invitation';
import {
  addPerson,
  archiveCustomer,
  type Customer,
  createCustomer,
  deleteCustomer,
  findCustomer,
  findLanguage,
  findMember,
  listCustomers,
  removePerson,
  renameCustomer,
  restoreCustomer,
} from './repository';
import { CustomersPage, type FailedForm } from './views';

const AGENCY_EMAIL = 'This email address belongs to the agency. Use another one.';
const ALREADY_MEMBER = 'This person is already a member of this company.';

/** The customers page, for the agency only. */
export const customerRoutes = new Hono<AppEnv>();

const showPage = (
  c: Context<AppEnv>,
  title: string,
  content: Markup,
  status: ContentfulStatusCode = 200,
) =>
  render(
    c,
    <Page
      title={title}
      viewer={c.var.viewer}
      agencyName={c.env.AGENCY_NAME}
      current="customers"
      notice={readNotice(c.req.query('notice'))}
    >
      {content}
    </Page>,
    status,
  );

async function show(c: Context<AppEnv>, failed?: FailedForm) {
  const page = <CustomersPage customers={await listCustomers(c.env.DB)} failed={failed} />;
  return showPage(c, 'Customers', page, failed ? 422 : 200);
}

/** Emails the invitation, and goes back to the page with what happened. */
async function inviteAndGoBack(
  c: Context<AppEnv>,
  person: Invitation,
  notice: NoticeKey,
  customerId?: string,
) {
  const sent = await invite(c.env, new URL(c.req.url).origin, person, customerId);
  return c.redirect(`/customers?notice=${sent ? notice : 'invitation-not-sent'}`, 303);
}

customerRoutes.get('/customers', (c) => show(c));

customerRoutes.post('/customers', async (c) => {
  const values = await readFields(c, CUSTOMER_FIELDS);
  const parsed = parseCustomer(values);
  if (!parsed.ok) return show(c, { customerId: null, values, errors: parsed.errors });
  const { company, person } = parsed.value;
  const added = await createCustomer(c.env.DB, company, person);
  if (added === 'agency') {
    return show(c, { customerId: null, values, errors: { email: AGENCY_EMAIL } });
  }
  return inviteAndGoBack(
    c,
    { ...person, language: person.language ?? null, company },
    'customer-added',
  );
});

customerRoutes.post(`/customers/${ID}/people`, async (c) => {
  const customerId = c.req.param('id');
  const customer = await findCustomer(c.env.DB, customerId);
  if (!customer || customer.archivedOn) return c.notFound();
  const values = { company: '', ...(await readFields(c, PERSON_FIELDS)) };
  const parsed = parsePerson(values);
  if (!parsed.ok) return show(c, { customerId, values, errors: parsed.errors });
  const added = await addPerson(c.env.DB, customerId, parsed.value);
  if (added === 'agency' || added === 'already a member') {
    const email = added === 'agency' ? AGENCY_EMAIL : ALREADY_MEMBER;
    return show(c, { customerId, values, errors: { email } });
  }
  const { email, language = null } = parsed.value;
  const known = await findLanguage(c.env.DB, email);
  const invitation = { email, language: known ?? language, company: customer.name };
  const notice = added === 'joined' ? 'member-added' : 'person-added';
  return inviteAndGoBack(c, invitation, notice, customerId);
});

customerRoutes.post(`/customers/${ID}/people/:personId/invite`, async (c) => {
  const customerId = c.req.param('id');
  const member = await findMember(c.env.DB, customerId, c.req.param('personId'));
  return member ? inviteAndGoBack(c, member, 'invited', customerId) : c.notFound();
});

customerRoutes.post(`/customers/${ID}/people/:personId/remove`, async (c) => {
  const removed = await removePerson(c.env.DB, c.req.param('id'), c.req.param('personId'));
  return removed ? c.redirect('/customers?notice=person-removed', 303) : c.notFound();
});

customerRoutes.post(`/customers/${ID}/rename`, async (c) => {
  const customer = await findCustomer(c.env.DB, c.req.param('id'));
  if (!customer) return c.notFound();
  const { company } = await readFields(c, ['company']);
  const parsed = parseCompany(company);
  if (!parsed.ok) {
    const values = { company, person: '', email: '', language: '' };
    return show(c, { customerId: customer.id, isRename: true, values, errors: parsed.errors });
  }
  await renameCustomer(c.env.DB, customer.id, parsed.value);
  return c.redirect('/customers?notice=customer-renamed', 303);
});

customerRoutes.post(`/customers/${ID}/archived`, async (c) => {
  const customer = await findCustomer(c.env.DB, c.req.param('id'));
  if (!customer) return c.notFound();
  if ((await readFields(c, ['status'])).status === 'archived') {
    await archiveCustomer(c.env.DB, customer.id, todayIn(c.env.TIME_ZONE));
    return c.redirect('/customers?notice=customer-archived', 303);
  }
  await restoreCustomer(c.env.DB, customer.id);
  return c.redirect('/customers?notice=customer-restored', 303);
});

function showDelete(c: Context<AppEnv>, customer: Customer, error?: string) {
  const { id, name, people, projects } = customer;
  const names = (items: { name: string }[]) => items.map((item) => item.name).join(', ');
  const page = (
    <DeletePage
      kind="customer"
      name={name}
      action={`/customers/${id}/delete`}
      back="/customers"
      error={error}
    >
      <p>
        {projects.length > 0
          ? `These projects are deleted too, with all updates, comments, images and files: ${names(projects)}.`
          : 'This customer has no projects.'}
      </p>
      <p>The records of what this customer approved stay, with the name and the email address.</p>
      {people.length > 0 && <p>These people lose their access: {names(people)}.</p>}
    </DeletePage>
  );
  return showPage(c, 'Delete customer', page, error ? 422 : 200);
}

const findComplete = async (c: Context<AppEnv>) =>
  (await listCustomers(c.env.DB)).find(({ id }) => id === c.req.param('id'));

customerRoutes.get(`/customers/${ID}/delete`, async (c) => {
  const customer = await findComplete(c);
  return customer ? showDelete(c, customer) : c.notFound();
});

customerRoutes.post(`/customers/${ID}/delete`, async (c) => {
  const customer = await findComplete(c);
  if (!customer) return c.notFound();
  const { confirm } = await readFields(c, ['confirm']);
  if (confirm !== customer.name) return showDelete(c, customer, WRONG_NAME);
  await deleteCustomer(c.env.DB, customer.id);
  c.executionCtx.waitUntil(emptyTrash(c.env));
  return c.redirect('/customers?notice=customer-deleted', 303);
});
