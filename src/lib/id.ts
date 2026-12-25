/** A route parameter that matches only the ids that the app creates. */
export const idParam = <Name extends string>(name: Name) =>
  `:${name}{[0-9a-f-]{36}}` as `:${Name}{[0-9a-f-]{36}}`;

export const ID = idParam('id');

/** The secret of a personal link in an address. */
export const TOKEN = ':token{[0-9a-f]{32}}' as const;
