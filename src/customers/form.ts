import { isLanguage } from '../i18n';
import { checkEmail, checkText, type Parsed, result } from '../lib/form';
import type { NewPerson } from './repository';

export const PERSON_FIELDS = ['person', 'email', 'language'] as const;
export const CUSTOMER_FIELDS = ['company', ...PERSON_FIELDS] as const;

export type CustomerField = (typeof CUSTOMER_FIELDS)[number];
export type CustomerValues = Record<CustomerField, string>;

const personErrors = (values: Record<'person' | 'email', string>) => ({
  person: checkText(values.person, 'a name', 90),
  email: checkEmail(values.email),
});

const personOf = (values: { person: string; email: string; language?: string }): NewPerson => ({
  name: values.person,
  email: values.email,
  language: isLanguage(values.language) ? values.language : null,
});

export const parsePerson = (
  values: Record<'person' | 'email', string> & { language?: string },
): Parsed<NewPerson, CustomerField> => result(personOf(values), personErrors(values));

export const parseCompany = (company: string): Parsed<string, CustomerField> =>
  result(company, { company: checkText(company, 'a company name', 90) });

export const parseCustomer = (
  values: CustomerValues,
): Parsed<{ company: string; person: NewPerson }, CustomerField> =>
  result(
    { company: values.company, person: personOf(values) },
    { company: checkText(values.company, 'a company name', 90), ...personErrors(values) },
  );
