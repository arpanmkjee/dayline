import { checkEmail, checkText, type Parsed, result } from '../lib/form';
import type { Person } from './repository';

export const PERSON_FIELDS = ['person', 'email'] as const;
export const CUSTOMER_FIELDS = ['company', ...PERSON_FIELDS] as const;

export type CustomerField = (typeof CUSTOMER_FIELDS)[number];
export type CustomerValues = Record<CustomerField, string>;

type NewPerson = Omit<Person, 'id'>;

const personErrors = (values: Record<'person' | 'email', string>) => ({
  person: checkText(values.person, 'a name', 90),
  email: checkEmail(values.email),
});

export const parsePerson = (
  values: Record<'person' | 'email', string>,
): Parsed<NewPerson, CustomerField> =>
  result({ name: values.person, email: values.email }, personErrors(values));

export const parseCompany = (company: string): Parsed<string, CustomerField> =>
  result(company, { company: checkText(company, 'a company name', 90) });

export const parseCustomer = (
  values: CustomerValues,
): Parsed<{ company: string; person: NewPerson }, CustomerField> =>
  result(
    { company: values.company, person: { name: values.person, email: values.email } },
    { company: checkText(values.company, 'a company name', 90), ...personErrors(values) },
  );
