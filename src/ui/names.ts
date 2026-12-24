import { en, type Words } from '../i18n';

/** "Lina, Jonas and Omar", or nothing for an empty list. */
export const joinNames = (names: string[], { and, comma }: Pick<Words, 'and' | 'comma'> = en) =>
  names.length > 1 ? `${names.slice(0, -1).join(comma)}${and}${names.at(-1)}` : names[0];
