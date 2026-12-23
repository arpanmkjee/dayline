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
  /** The projects that this company can see. */
  projectIds: Set<string>;
}

/** Every company, with its people and its access. */
export async function listCustomers(db: D1Database): Promise<Customer[]> {
  const [customers, people, access] = (await db.batch([
    db.prepare('SELECT id, name FROM customers ORDER BY name, created_at'),
    db.prepare(
      'SELECT id, name, email, customer_id FROM users WHERE customer_id IS NOT NULL ORDER BY created_at, name',
    ),
    db.prepare('SELECT customer_id, project_id FROM project_customers'),
  ])) as [
    D1Result<CustomerName>,
    D1Result<Person & { customer_id: string }>,
    D1Result<{ customer_id: string; project_id: string }>,
  ];
  const byId = new Map<string, Customer>(
    customers.results.map(({ id, name }) => [id, { id, name, people: [], projectIds: new Set() }]),
  );
  for (const { customer_id, ...person } of people.results)
    byId.get(customer_id)?.people.push(person);
  for (const row of access.results) byId.get(row.customer_id)?.projectIds.add(row.project_id);
  return [...byId.values()];
}

export const listCustomerNames = async (db: D1Database) =>
  (await db.prepare('SELECT id, name FROM customers ORDER BY name').all<CustomerName>()).results;

export const customerExists = async (db: D1Database, id: string) =>
  (await db.prepare('SELECT 1 FROM customers WHERE id = ?').bind(id).first()) !== null;

const insertPerson = (db: D1Database, customerId: string, person: Omit<Person, 'id'>) =>
  db
    .prepare(
      `INSERT INTO users (id, role, customer_id, name, email, created_at)
       VALUES (?, 'customer', ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), customerId, person.name, person.email, nowInSeconds());

/** Runs the statements together. Returns false when an email address is taken. */
async function runUnlessEmailTaken(
  db: D1Database,
  statements: D1PreparedStatement[],
): Promise<boolean> {
  try {
    await db.batch(statements);
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed: users.email')) {
      return false;
    }
    throw error;
  }
}

export function createCustomer(
  db: D1Database,
  name: string,
  person: Omit<Person, 'id'>,
): Promise<boolean> {
  const id = crypto.randomUUID();
  return runUnlessEmailTaken(db, [
    db
      .prepare('INSERT INTO customers (id, name, created_at) VALUES (?, ?, ?)')
      .bind(id, name, nowInSeconds()),
    insertPerson(db, id, person),
  ]);
}

export const addPerson = (db: D1Database, customerId: string, person: Omit<Person, 'id'>) =>
  runUnlessEmailTaken(db, [insertPerson(db, customerId, person)]);

/** Their sessions and codes go too, because the database deletes them together. */
export async function removePerson(
  db: D1Database,
  customerId: string,
  personId: string,
): Promise<boolean> {
  const removed = await db
    .prepare(
      `DELETE FROM users WHERE id = ? AND customer_id = ? AND role = 'customer' RETURNING id`,
    )
    .bind(personId, customerId)
    .first();
  return removed !== null;
}

/** Replaces the company's access with exactly these projects. */
export async function setAccess(
  db: D1Database,
  customerId: string,
  projectIds: string[],
): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM project_customers WHERE customer_id = ?').bind(customerId),
    db
      .prepare(
        `INSERT INTO project_customers (project_id, customer_id)
         SELECT id, ? FROM projects WHERE id IN (SELECT value FROM json_each(?))`,
      )
      .bind(customerId, JSON.stringify(projectIds)),
  ]);
}
