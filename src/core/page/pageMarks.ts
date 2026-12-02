/**
 * The plugin's own marks on a topic page that a person does not need to see
 * while writing: the lines that open and close its parts, and the note id at
 * the end of each quote. Reading view already hides them (they are comments);
 * these ranges let the editor hide them too. Nothing here changes the text.
 */

const PART_MARK = /^<!-- \/?topic-scout:[a-z]+ -->\s*$/;
const QUOTE_KEY = /^-\s.*\]\](\s*%%[0-9a-f]+(?:#\d+)?%%\s*)$/;

/** What to hide on one line: the whole line, a range of it, or nothing. */
export type LineMark = { kind: 'line' } | { kind: 'range'; from: number; to: number } | undefined;

export function pageMarkOf(line: string): LineMark {
  if (PART_MARK.test(line)) return { kind: 'line' };
  const key = QUOTE_KEY.exec(line)?.[1];
  return key ? { kind: 'range', from: line.length - key.length, to: line.length } : undefined;
}
