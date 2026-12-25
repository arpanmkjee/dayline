import { toPlainText } from '../messages/text';

const MAX_TITLE = 90;

/** The first line of a report is its title, so nobody has to think of one. */
export function titleOf(report: string): string {
  const line =
    toPlainText(report)
      .split('\n')
      .find((part) => part.trim()) ?? '';
  const letters = [...line.trim()];
  return letters.length > MAX_TITLE
    ? `${letters.slice(0, MAX_TITLE).join('').trimEnd()}…`
    : letters.join('');
}
