import type { Errors } from '../lib/form';
import type { Project } from '../projects/repository';
import { Field } from '../ui/field';
import type { CustomerField, CustomerValues } from './form';
import type { Customer } from './repository';

/** What was typed in a form that had errors, so that nothing is lost. */
export interface FailedForm {
  /** The company whose "Add a person" form failed, or null for "Add a customer". */
  customerId: string | null;
  values: CustomerValues;
  errors: Errors<CustomerField>;
}

interface PersonFieldsProps {
  failed?: FailedForm;
  personLabel: string;
}

const PersonFields = ({ failed, personLabel }: PersonFieldsProps) => (
  <>
    <Field
      label={personLabel}
      name="person"
      value={failed?.values.person}
      error={failed?.errors.person}
      maxlength={90}
      required
    />
    <Field
      label="Email address"
      name="email"
      type="email"
      value={failed?.values.email}
      error={failed?.errors.email}
      required
    />
  </>
);

interface CardProps {
  customer: Customer;
  projects: Project[];
  failed?: FailedForm;
}

const CustomerCard = ({ customer, projects, failed }: CardProps) => (
  <article class="card stack">
    <h2>{customer.name}</h2>
    {customer.people.length === 0 && <p>Nobody at this company can sign in.</p>}
    <ul class="people">
      {customer.people.map((person) => (
        <li>
          <div>
            <strong>{person.name}</strong>
            <br />
            <span class="email">{person.email}</span>
          </div>
          <details>
            <summary aria-label={`Remove ${person.name}`}>Remove</summary>
            <form method="post" action={`/customers/${customer.id}/people/${person.id}/remove`}>
              <button type="submit" class="button button-danger">
                Yes, remove {person.name}
              </button>
            </form>
          </details>
        </li>
      ))}
    </ul>
    <details open={failed !== undefined}>
      <summary>Add a person</summary>
      <form method="post" action={`/customers/${customer.id}/people`} class="stack">
        <PersonFields failed={failed} personLabel="Name" />
        <button type="submit" class="button button-light">
          Add person
        </button>
      </form>
    </details>
    <form method="post" action={`/customers/${customer.id}/access`} class="stack">
      <fieldset>
        <legend>Projects they can see</legend>
        {projects.length === 0 && <p>There are no projects yet.</p>}
        {projects.map((project) => (
          <label class="check">
            <input
              type="checkbox"
              name="project"
              value={project.id}
              checked={customer.projectIds.has(project.id)}
            />
            {project.name}
          </label>
        ))}
      </fieldset>
      {projects.length > 0 && (
        <button type="submit" class="button button-light">
          Save access<span class="visually-hidden"> for {customer.name}</span>
        </button>
      )}
    </form>
  </article>
);

interface PageProps {
  customers: Customer[];
  projects: Project[];
  failed?: FailedForm;
}

export const CustomersPage = ({ customers, projects, failed }: PageProps) => {
  const failedNew = failed?.customerId === null ? failed : undefined;
  return (
    <>
      <div class="stack-small">
        <h1>Customers</h1>
        <p class="lead">Each person sees only the projects you select for their company.</p>
      </div>
      <div class="customer-grid">
        {customers.map((customer) => (
          <CustomerCard
            customer={customer}
            projects={projects}
            failed={failed?.customerId === customer.id ? failed : undefined}
          />
        ))}
      </div>
      <form method="post" action="/customers" class="card card-tint form-grid">
        <h2>Add a customer</h2>
        <Field
          label="Company"
          name="company"
          value={failedNew?.values.company}
          error={failedNew?.errors.company}
          maxlength={90}
          required
        />
        <PersonFields failed={failedNew} personLabel="Contact person" />
        <button type="submit" class="button">
          Add customer
        </button>
      </form>
    </>
  );
};
