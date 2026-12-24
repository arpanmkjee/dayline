import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { readFields } from '../lib/form';
import { ID } from '../lib/id';
import { Page } from '../ui/layout';
import { type NoticeKey, readNotice } from '../ui/notices';
import { render } from '../ui/render';
import { CUSTOMER_FIELDS, PERSON_FIELDS, parseCustomer, parsePerson } from './form';
import { invite } from './invitation';
import {
  addPerson,
  createCustomer,
  findCustomer,
  findMember,
  listCustomers,
  removePerson,
} from './repository';
import { CustomersPage, type FailedForm } from './views';

const AGENCY_EMAIL = 'This email address belongs to the agency. Use another one.';
const ALREADY_MEMBER = 'This person is already a member of this company.';

/** The customers page, for the agency only. */
export const customerRoutes = new Hono<AppEnv>();

async function show(c: Context<AppEnv>, failed?: FailedForm) {
  const customers = await listCustomers(c.env.DB);
  return render(
    c,
    <Page
      title="Customers"
      viewer={c.var.viewer}
      agencyName={c.env.AGENCY_NAME}
      current="customers"
      notice={readNotice(c.req.query('notice'))}
    >
      <CustomersPage customers={customers} failed={failed} />
    </Page>,
    failed ? 422 : 200,
  );
}

/** Emails the invitation, and goes back to the page with what happened. */
async function inviteAndGoBack(
  c: Context<AppEnv>,
  person: { email: string; company: string },
  notice: NoticeKey,
) {
  const sent = await invite(c.env, new URL(c.req.url).origin, person);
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
  return inviteAndGoBack(c, { email: person.email, company }, 'customer-added');
});

customerRoutes.post(`/customers/${ID}/people`, async (c) => {
  const customerId = c.req.param('id');
  const customer = await findCustomer(c.env.DB, customerId);
  if (!customer) return c.notFound();
  const values = { company: '', ...(await readFields(c, PERSON_FIELDS)) };
  const parsed = parsePerson(values);
  if (!parsed.ok) return show(c, { customerId, values, errors: parsed.errors });
  const added = await addPerson(c.env.DB, customerId, parsed.value);
  if (added === 'agency' || added === 'already a member') {
    const email = added === 'agency' ? AGENCY_EMAIL : ALREADY_MEMBER;
    return show(c, { customerId, values, errors: { email } });
  }
  const invitation = { email: parsed.value.email, company: customer.name };
  return inviteAndGoBack(c, invitation, added === 'joined' ? 'member-added' : 'person-added');
});

customerRoutes.post(`/customers/${ID}/people/:personId/invite`, async (c) => {
  const member = await findMember(c.env.DB, c.req.param('id'), c.req.param('personId'));
  return member ? inviteAndGoBack(c, member, 'invited') : c.notFound();
});

customerRoutes.post(`/customers/${ID}/people/:personId/remove`, async (c) => {
  const removed = await removePerson(c.env.DB, c.req.param('id'), c.req.param('personId'));
  return removed ? c.redirect('/customers?notice=person-removed', 303) : c.notFound();
});
