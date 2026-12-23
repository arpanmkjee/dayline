import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { readFields, readForm } from '../lib/form';
import { ID } from '../lib/id';
import { listVisibleProjects } from '../projects/repository';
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
  setAccess,
} from './repository';
import { CustomersPage, type FailedForm } from './views';

const EMAIL_TAKEN = 'This email address already has access. Use another one.';

/** The customers page, for the agency only. */
export const customerRoutes = new Hono<AppEnv>();

async function show(c: Context<AppEnv>, failed?: FailedForm) {
  const [customers, projects] = await Promise.all([
    listCustomers(c.env.DB),
    listVisibleProjects(c.env.DB, c.var.viewer),
  ]);
  return render(
    c,
    <Page
      title="Customers"
      viewer={c.var.viewer}
      agencyName={c.env.AGENCY_NAME}
      current="customers"
      notice={readNotice(c.req.query('notice'))}
    >
      <CustomersPage customers={customers} projects={projects} failed={failed} />
    </Page>,
    failed ? 422 : 200,
  );
}

customerRoutes.get('/customers', (c) => show(c));

customerRoutes.post('/customers', async (c) => {
  const values = await readFields(c, CUSTOMER_FIELDS);
  const parsed = parseCustomer(values);
  if (!parsed.ok) return show(c, { customerId: null, values, errors: parsed.errors });
  if (!(await createCustomer(c.env.DB, parsed.value.company, parsed.value.person))) {
    return show(c, { customerId: null, values, errors: { email: EMAIL_TAKEN } });
  }
  return c.redirect('/customers?notice=customer-added', 303);
});

customerRoutes.post(`/customers/${ID}/people`, async (c) => {
  const customerId = c.req.param('id');
  if (!(await customerExists(c.env.DB, customerId))) return c.notFound();
  const values = { company: '', ...(await readFields(c, PERSON_FIELDS)) };
  const parsed = parsePerson(values);
  if (!parsed.ok) return show(c, { customerId, values, errors: parsed.errors });
  if (!(await addPerson(c.env.DB, customerId, parsed.value))) {
    return show(c, { customerId, values, errors: { email: EMAIL_TAKEN } });
  }
  return c.redirect('/customers?notice=person-added', 303);
});

customerRoutes.post(`/customers/${ID}/people/:personId/remove`, async (c) => {
  const removed = await removePerson(c.env.DB, c.req.param('id'), c.req.param('personId'));
  return removed ? c.redirect('/customers?notice=person-removed', 303) : c.notFound();
});

customerRoutes.post(`/customers/${ID}/access`, async (c) => {
  const customerId = c.req.param('id');
  if (!(await customerExists(c.env.DB, customerId))) return c.notFound();
  const form = await readForm(c);
  const projectIds = form.getAll('project').filter((value) => typeof value === 'string');
  await setAccess(c.env.DB, customerId, projectIds);
  return c.redirect('/customers?notice=access-saved', 303);
});
