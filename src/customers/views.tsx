import { LANGUAGES } from '../i18n';
import type { Errors } from '../lib/form';
import { Field } from '../ui/field';
import type { CustomerField, CustomerValues } from './form';
import type { Customer } from './repository';

/** What was typed in a form that had errors, so that nothing is lost. */
export interface FailedForm {
  /** The company whose "Add a person" form failed, or null for "Add a customer". */
  customerId: string | null;
  /** The "Rename" form of the company failed, not "Add a person". */
  isRename?: boolean;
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
    <Field label="Language of their pages and emails" name="language">
      {Object.entries(LANGUAGES).map(([value, name]) => (
        <option value={value} lang={value} selected={value === failed?.values.language}>
          {name}
        </option>
      ))}
    </Field>
  </>
);

interface CardProps {
  customer: Customer;
  failed?: FailedForm;
}

const CustomerCard = ({ customer, failed }: CardProps) => (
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
          <div class="row-tools">
            <form method="post" action={`/customers/${customer.id}/people/${person.id}/invite`}>
              <button type="submit" class="link-button">
                Invite again<span class="visually-hidden">: {person.name}</span>
              </button>
            </form>
            <details>
              <summary aria-label={`Remove ${person.name}`}>Remove</summary>
              <form method="post" action={`/customers/${customer.id}/people/${person.id}/remove`}>
                <button type="submit" class="button button-danger">
                  Yes, remove {person.name}
                </button>
              </form>
            </details>
          </div>
        </li>
      ))}
    </ul>
    <details open={failed !== undefined && !failed.isRename}>
      <summary>Add a person</summary>
      <form method="post" action={`/customers/${customer.id}/people`} class="stack">
        <PersonFields failed={failed?.isRename ? undefined : failed} personLabel="Name" />
        <button type="submit" class="button button-light">
          Add and invite person
        </button>
      </form>
    </details>
    <div class="stack-small">
      <h3>Projects</h3>
      {customer.projects.length === 0 && (
        <p>No projects yet. You choose the customer on the page of a project.</p>
      )}
      <ul class="plain-list">
        {customer.projects.map((project) => (
          <li>
            <a href={`/projects/${project.id}`}>{project.name}</a>
          </li>
        ))}
      </ul>
    </div>
    <div class="row-tools">
      <details open={failed?.isRename}>
        <summary aria-label={`Rename ${customer.name}`}>Rename</summary>
        <form method="post" action={`/customers/${customer.id}/rename`} class="stack">
          <Field
            label="New company name"
            name="company"
            value={failed?.isRename ? failed.values.company : customer.name}
            error={failed?.isRename ? failed.errors.company : undefined}
            maxlength={90}
            required
          />
          <button type="submit" class="button button-light">
            Save name
          </button>
        </form>
      </details>
      <details>
        <summary aria-label={`Archive ${customer.name}`}>Archive</summary>
        <form method="post" action={`/customers/${customer.id}/archived`} class="stack-small">
          <p>
            The projects are archived too, and the people can no longer sign in. Nothing is deleted.
          </p>
          <button type="submit" name="status" value="archived" class="button button-light">
            Yes, archive {customer.name}
          </button>
        </form>
      </details>
      <a href={`/customers/${customer.id}/delete`} class="tool-link">
        Delete<span class="visually-hidden"> {customer.name}</span>
      </a>
    </div>
  </article>
);

const ArchivedCustomers = ({ customers }: { customers: Customer[] }) => (
  <details>
    <summary>Archived customers ({customers.length})</summary>
    <ul class="card rows">
      {customers.map(({ id, name }) => (
        <li class="row">
          <strong>{name}</strong>
          <span class="row-tools">
            <form method="post" action={`/customers/${id}/archived`}>
              <button type="submit" name="status" value="open" class="link-button">
                Restore<span class="visually-hidden"> {name}</span>
              </button>
            </form>
            <a href={`/customers/${id}/delete`} class="tool-link">
              Delete<span class="visually-hidden"> {name}</span>
            </a>
          </span>
        </li>
      ))}
    </ul>
  </details>
);

interface PageProps {
  customers: Customer[];
  failed?: FailedForm;
}

export const CustomersPage = ({ customers, failed }: PageProps) => {
  const archived = customers.filter(({ archivedOn }) => archivedOn);
  const failedNew = failed?.customerId === null ? failed : undefined;
  return (
    <>
      <div class="stack-small">
        <h1>Customers</h1>
        <p class="lead">
          A person can be at more than one company, and sees only the projects of their companies.
        </p>
      </div>
      <div class="customer-grid">
        {customers
          .filter(({ archivedOn }) => !archivedOn)
          .map((customer) => (
            <CustomerCard
              customer={customer}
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
          Add and invite customer
        </button>
      </form>
      {archived.length > 0 && <ArchivedCustomers customers={archived} />}
    </>
  );
};
