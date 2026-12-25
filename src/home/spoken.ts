import type { Words } from '../i18n';

/** The languages that Dayline can translate the names of. Others stay as the owner typed them. */
const CODES =
  'af ar az be bg bn bs ca cs cy da de el en es et eu fa fi fr ga gl gu he hi hr hu hy id is it ja ka kk kn ko lt lv mk ml mr ms mt nb ne nl no pa pl ps pt ro ru sk sl so sq sr sv sw ta te th tl tr uk ur uz vi zu zh'.split(
    ' ',
  );

const nameIn = (locale: string, code: string) =>
  new Intl.DisplayNames(locale, { type: 'language' }).of(code) ?? code;

const plain = (name: string) => name.toLocaleLowerCase('en');

/**
 * "English, Portuguese" in the language of the visitor, such as "Englisch und
 * Portugiesisch". The owner types the names in English or in the language itself.
 */
export function describeSpoken(spoken: string, { locale }: Words): string {
  const codes = new Map(
    CODES.flatMap((code) => [
      [plain(nameIn(code, code)), code],
      [plain(nameIn('en', code)), code],
    ]),
  );
  const names = spoken
    .split(/[,،;]/)
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => {
      const code = codes.get(plain(name));
      return code ? nameIn(locale, code) : name;
    });
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names);
}
