import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { readFields } from '../lib/form';
import { ID } from '../lib/id';
import { Page } from '../ui/layout';
import { readNotice } from '../ui/notices';
import { render } from '../ui/render';
import { CUSTOMER_FIELDS, PERSON_FIELDS, parseCustomer, parsePerson } from './form';
import {
  addPerson,
  createCustomer,
  customerExists,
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

customerRoutes.get('/customers', (c) => show(c));

customerRoutes.post('/customers', async (c) => {
  const values = await readFields(c, CUSTOMER_FIELDS);
  const parsed = parseCustomer(values);
  if (!parsed.ok) return show(c, { customerId: null, values, errors: parsed.errors });
  const added = await createCustomer(c.env.DB, parsed.value.company, parsed.value.person);
  if (added === 'agency') {
    return show(c, { customerId: null, values, errors: { email: AGENCY_EMAIL } });
  }
  return c.redirect('/customers?notice=customer-added', 303);
});

customerRoutes.post(`/customers/${ID}/people`, async (c) => {
  const customerId = c.req.param('id');
  if (!(await customerExists(c.env.DB, customerId))) return c.notFound();
  const values = { company: '', ...(await readFields(c, PERSON_FIELDS)) };
  const parsed = parsePerson(values);
  if (!parsed.ok) return show(c, { customerId, values, errors: parsed.errors });
  const added = await addPerson(c.env.DB, customerId, parsed.value);
  if (added === 'agency' || added === 'already a member') {
    const email = added === 'agency' ? AGENCY_EMAIL : ALREADY_MEMBER;
    return show(c, { customerId, values, errors: { email } });
  }
  const notice = added === 'joined' ? 'member-added' : 'person-added';
  return c.redirect(`/customers?notice=${notice}`, 303);
});

customerRoutes.post(`/customers/${ID}/people/:personId/remove`, async (c) => {
  const removed = await removePerson(c.env.DB, c.req.param('id'), c.req.param('personId'));
  return removed ? c.redirect('/customers?notice=person-removed', 303) : c.notFound();
});
