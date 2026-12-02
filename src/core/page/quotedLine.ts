/**
 * One line of a topic page's "Notes" part, written and read back. The line
 * carries what it needs to find its source again: a link to the source's
 * block, labelled with the day, and, in an Obsidian comment (hidden while
 * reading), the id of the note it was written from. When the words on the
 * page no longer match that id, the person changed them here, and the source
 * line follows.
 *
 *   - Ayşe indirim istedi. [[2026-11-25#^ts-0372ca92|25 Kas 2026]] %%7f3a91c2d0e4b5%%
 *
 * Everything between the dash and the link is the words: nothing else on the
 * line can be mistaken for them, whatever the person types.
 */

/** A note id: the fingerprint of its words, `#2` for a second copy in the same file. */
const QUOTED = /^-\s+(.*?)\s*\[\[([^\]|]+)\|([^\]]*)\]\]\s*%%([0-9a-f]+(?:#\d+)?)%%\s*$/;

/** What versions 0.2.0 and 0.3.0 wrote: a dated line with a `↗` link. Recognised, never synced, rewritten. */
const OLD_QUOTE = /^-\s.*\[\[[^\]|]+\|↗\]\](?:\s*%%[^%]*%%)?\s*$/;

export interface QuotedLine {
  /** The source block, as a link names it: `2026-11-25#^ts-0372ca92`. */
  target: string;
  /** The id of the source note this line was written from. */
  key: string;
  /** The words as they stand on the page now. */
  words: string;
}

export function quotedLine(day: string, words: string, target: string, key: string): string {
  return `- ${words} [[${target}|${day}]] %%${key}%%`;
}

/** The line read back, or `undefined` for a line this version did not write. */
export function readQuotedLine(line: string): QuotedLine | undefined {
  if (OLD_QUOTE.test(line)) return undefined;
  const match = QUOTED.exec(line);
  return match ? { words: match[1] ?? '', target: match[2] ?? '', key: match[4] ?? '' } : undefined;
}

/** Whether the plugin wrote this line, now or in an earlier version. */
export function isPluginLine(line: string): boolean {
  return readQuotedLine(line) !== undefined || OLD_QUOTE.test(line);
}

/** The path (with `.md`) of the note a quoted line comes from. */
export function sourcePathOf(target: string): string {
  const cut = target.indexOf('#^');
  return `${cut < 0 ? target : target.slice(0, cut)}.md`;
}

/** The fingerprint part of a note id (`#2` dropped). */
function fingerprintOf(key: string): string {
  return key.split('#')[0] ?? key;
}

/**
 * The quotes in a "Notes" part whose words the person changed on the page:
 * their words no longer give the fingerprint they were written with. A quote
 * emptied of words is left out: deleting the words here never deletes them in
 * the note.
 */
export function editedQuotes(part: string, fingerprintOfWords: (words: string) => string): QuotedLine[] {
  return part
    .split('\n')
    .map(readQuotedLine)
    .filter((quote): quote is QuotedLine => quote !== undefined && quote.words.trim() !== '')
    .filter((quote) => fingerprintOfWords(quote.words) !== fingerprintOf(quote.key));
}
