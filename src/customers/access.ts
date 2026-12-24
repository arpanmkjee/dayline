/**
 * The memberships that give access, for use in place of the table. Everything
 * that decides what a customer can see or gets by email must use this, because
 * the people of an archived customer have no access.
 */
export const ACTIVE_MEMBERSHIPS = `(
  SELECT memberships.user_id, memberships.customer_id
  FROM memberships JOIN customers ON customers.id = memberships.customer_id
  WHERE customers.archived_on IS NULL)`;
