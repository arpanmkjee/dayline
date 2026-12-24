import { nowInSeconds } from '../lib/time';

export interface CustomerName {
  id: string;
  name: string;
}

export interface Person {
  id: string;
  name: string;
  email: string;
}

export interface Customer extends CustomerName {
  people: Person[];
  projects: { id: string; name: string }[];
}

/** Every company, with its people and its projects. */
export async function listCustomers(db: D1Database): Promise<Customer[]> {
  const [customers, people, projects] = (await db.batch([
    db.prepare('SELECT id, name FROM customers ORDER BY name, created_at'),
    db.prepare(
      `SELECT users.id, name, email, customer_id
       FROM memberships JOIN users ON users.id = memberships.user_id
       ORDER BY memberships.created_at, name`,
    ),
    db.prepare(
      `SELECT id, name, customer_id FROM projects WHERE customer_id IS NOT NULL
       ORDER BY start_date DESC, name`,
    ),
  ])) as [
    D1Result<CustomerName>,
    D1Result<Person & { customer_id: string }>,
    D1Result<{ id: string; name: string; customer_id: string }>,
  ];
  const byId = new Map<string, Customer>(
    customers.results.map(({ id, name }) => [id, { id, name, people: [], projects: [] }]),
  );
  for (const { customer_id, ...person } of people.results)
    byId.get(customer_id)?.people.push(person);
  for (const { customer_id, ...project } of projects.results) {
    byId.get(customer_id)?.projects.push(project);
  }
  return [...byId.values()];
}

export const listCustomerNames = async (db: D1Database) =>
  (await db.prepare('SELECT id, name FROM customers ORDER BY name').all<CustomerName>()).results;

export const findCustomer = (db: D1Database, id: string) =>
  db.prepare('SELECT id, name FROM customers WHERE id = ?').bind(id).first<CustomerName>();

/** Returns null when the person is not a member of this company. */
export const findMember = (db: D1Database, customerId: string, personId: string) =>
  db
    .prepare(
      `SELECT users.email, customers.name AS company FROM memberships
       JOIN users ON users.id = memberships.user_id
       JOIN customers ON customers.id = memberships.customer_id
       WHERE customers.id = ? AND users.id = ?`,
    )
    .bind(customerId, personId)
    .first<{ email: string; company: string }>();

type NewPerson = Omit<Person, 'id'>;

/**
 * Makes the person a member of the company, and creates the person if the email
 * address is new. A known person keeps their name. Agency people cannot become
 * members, so the last statement adds nothing for them.
 */
const joinStatements = (db: D1Database, customerId: string, person: NewPerson) => [
  db
    .prepare(
      `INSERT INTO users (id, role, name, email, created_at) VALUES (?, 'customer', ?, ?, ?)
       ON CONFLICT (email) DO NOTHING`,
    )
    .bind(crypto.randomUUID(), person.name, person.email, nowInSeconds()),
  db
    .prepare(
      `INSERT INTO memberships (user_id, customer_id, created_at)
       SELECT id, ?, ? FROM users WHERE email = ? AND role = 'customer'
       ON CONFLICT DO NOTHING`,
    )
    .bind(customerId, nowInSeconds(), person.email),
];

const isAgencyEmail = async (db: D1Database, email: string) =>
  (await db
    .prepare("SELECT 1 FROM users WHERE email = ? AND role = 'agency'")
    .bind(email)
    .first()) !== null;

/** "joined" means that the person already existed at another company. */
export type AddResult = 'added' | 'joined' | 'already a member' | 'agency';

export async function createCustomer(
  db: D1Database,
  name: string,
  person: NewPerson,
): Promise<AddResult> {
  if (await isAgencyEmail(db, person.email)) return 'agency';
  const id = crypto.randomUUID();
  const [, added] = await db.batch([
    db
      .prepare('INSERT INTO customers (id, name, created_at) VALUES (?, ?, ?)')
      .bind(id, name, nowInSeconds()),
    ...joinStatements(db, id, person),
  ]);
  return added?.meta.changes ? 'added' : 'joined';
}

export async function addPerson(
  db: D1Database,
  customerId: string,
  person: NewPerson,
): Promise<AddResult> {
  if (await isAgencyEmail(db, person.email)) return 'agency';
  const [added, joined] = await db.batch(joinStatements(db, customerId, person));
  if (!joined?.meta.changes) return 'already a member';
  return added?.meta.changes ? 'added' : 'joined';
}

/**
 * Ends the membership. A person without any company is deleted, and their
 * sessions and codes go with them.
 */
export async function removePerson(
  db: D1Database,
  customerId: string,
  personId: string,
): Promise<boolean> {
  const [ended] = await db.batch([
    db
      .prepare('DELETE FROM memberships WHERE user_id = ? AND customer_id = ?')
      .bind(personId, customerId),
    db
      .prepare(
        `DELETE FROM users WHERE id = ?1 AND role = 'customer'
         AND NOT EXISTS (SELECT 1 FROM memberships WHERE user_id = ?1)`,
      )
      .bind(personId),
  ]);
  return Boolean(ended?.meta.changes);
}
