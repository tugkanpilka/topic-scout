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

/**
 * A page note's id as this plugin makes it: a link to its block
 * (`2026-12-01#^ts-a1b2`), then `@` and the note's own key within the file.
 */
export function noteIdOf(linkPath: string, blockId: string, textKey: string): string {
  return `${linkPath}#^${blockId}@${textKey}`;
}

/** The part of a page note's id that is an Obsidian link to its block. */
export function linkTargetOf(noteId: string): string {
  const at = noteId.lastIndexOf('@');
  return at < 0 ? noteId : noteId.slice(0, at);
}

/** The path (with `.md`), block id and text key inside a page note's id. */
export function partsOfNoteId(noteId: string): { path: string; blockId: string; textKey: string } {
  const target = linkTargetOf(noteId);
  const cut = target.lastIndexOf('#^');
  return { path: `${target.slice(0, cut)}.md`, blockId: target.slice(cut + 2), textKey: noteId.slice(target.length + 1) };
}
