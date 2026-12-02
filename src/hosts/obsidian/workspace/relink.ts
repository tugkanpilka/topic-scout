/**
 * Moving a note to another topic: its link to the old topic becomes a link
 * to the new one, in place. Everything else on the line stays as it is.
 */

/** `[[target]]`, `[[target#part]]`, `[[target|label]]`, never an embed. */
const LINK = /(?<!!)\[\[([^\]|#]*)((?:#[^\]|]*)?)((?:\|[^\]]*)?)\]\]/g;

/** The line with each link whose target `isOld` replaced by `newLink`. */
export function relinkLine(line: string, isOld: (target: string) => boolean, newLink: string): string {
  return line.replace(LINK, (whole: string, target: string) => (isOld(target.trim()) ? newLink : whole));
}

/** The line that carries a block id, or -1. */
export function lineWithBlockId(lines: string[], blockId: string): number {
  const ending = new RegExp(`\\s\\^${blockId.replace(/[^A-Za-z0-9-]/g, '')}\\s*$`);
  return lines.findIndex((line) => ending.test(line));
}

/** A page note's id as this plugin makes it (`2026-12-01#^ts-a1b2`): the note's path and block id. */
export function noteIdOf(linkPath: string, blockId: string): string {
  return `${linkPath}#^${blockId}`;
}

/** The path (with `.md`) and block id inside a page note's id. */
export function partsOfNoteId(noteId: string): { path: string; blockId: string } {
  const cut = noteId.lastIndexOf('#^');
  return { path: `${noteId.slice(0, cut)}.md`, blockId: noteId.slice(cut + 2) };
}
