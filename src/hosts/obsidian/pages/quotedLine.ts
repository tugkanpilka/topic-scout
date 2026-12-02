/**
 * One line of a topic page's "Notes" part, written and read back. The line
 * carries what it needs to find its source again: a link to the source's
 * block and, in an Obsidian comment (hidden while reading), the key of the
 * words it was written from. When the words on the page no longer match that
 * key, the person changed them here, and the source line follows.
 *
 *   - 25 Kas 2026: Ayşe indirim istedi. [[2026-11-25#^ts-0372ca92|↗]] %%7f3a91c2d0e4b5%%
 */

const SOURCE_LABEL = '↗';
const QUOTED = /^-\s+(?:[^[\]%]*?:\s+)?(.*?)\s*\[\[([^\]|]+)\|↗\]\]\s*%%([0-9a-f]+)%%\s*$/;

export interface QuotedLine {
  /** The source block, as a link names it: `2026-11-25#^ts-0372ca92`. */
  target: string;
  /** The key of the source words this line was written from. */
  key: string;
  /** The words as they stand on the page now. */
  words: string;
}

export function quotedLine(day: string, words: string, target: string, key: string): string {
  return `- ${day}: ${words} [[${target}|${SOURCE_LABEL}]] %%${key}%%`;
}

/** The line read back, or `undefined` for a line the plugin did not write. */
export function readQuotedLine(line: string): QuotedLine | undefined {
  const match = QUOTED.exec(line);
  return match ? { words: match[1] ?? '', target: match[2] ?? '', key: match[3] ?? '' } : undefined;
}

/** A quote written by version 0.2.0, before quotes carried their key: the next refresh replaces it. */
const OLD_QUOTE = /^-\s.*\[\[[^\]|]+\|↗\]\]\s*$/;

/** Whether the plugin wrote this line, now or in an earlier version. */
export function isPluginLine(line: string): boolean {
  return readQuotedLine(line) !== undefined || OLD_QUOTE.test(line);
}

/** The path (with `.md`) of the note a quoted line comes from. */
export function sourcePathOf(target: string): string {
  const cut = target.indexOf('#^');
  return `${cut < 0 ? target : target.slice(0, cut)}.md`;
}

/**
 * The quotes in a "Notes" part whose words the person changed on the page:
 * their words no longer give the key they were written with.
 */
export function editedQuotes(part: string, keyOf: (words: string) => string): QuotedLine[] {
  return part
    .split('\n')
    .map(readQuotedLine)
    .filter((quote): quote is QuotedLine => quote !== undefined && keyOf(quote.words) !== quote.key);
}
