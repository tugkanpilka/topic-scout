/**
 * A line of a note in three pieces: its marks in front (indent, quote marks,
 * a list or task marker), its words, and its tail (the run of links the
 * plugin puts at the end, and a block id). Changing the words of a line from
 * a topic page keeps the marks and the tail as they were.
 */

const HEAD = /^(\s*(?:>\s?)*\s*(?:[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+)?)/;
const TAIL = /((?:\s*(?<!!)\[\[[^\]]*\]\])*(?:\s+\^[A-Za-z0-9-]+)?\s*)$/;

export interface LineParts {
  head: string;
  words: string;
  tail: string;
}

export function partsOf(line: string): LineParts {
  const head = HEAD.exec(line)?.[1] ?? '';
  const rest = line.slice(head.length);
  const tail = TAIL.exec(rest)?.[1] ?? '';
  return { head, words: rest.slice(0, rest.length - tail.length), tail };
}

/** The line with new words, its marks and tail kept. */
export function withWords(line: string, words: string): string {
  const { head, tail } = partsOf(line);
  return `${head}${words.trim()}${tail}`;
}
