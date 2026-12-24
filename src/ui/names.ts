/** "Lina, Jonas and Omar", or nothing for an empty list. */
export const joinNames = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
