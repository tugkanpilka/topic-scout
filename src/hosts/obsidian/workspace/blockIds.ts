/**
 * Obsidian block ids (`^abc-1`) at the end of a line. A topic page shows a
 * paragraph by embedding it through its block id, so every paragraph the
 * plugin links gets one. Plain text in, plain text out.
 */

/** A block id at the very end of a line, with the space before it. */
const TRAILING_BLOCK_ID = /\s+\^([A-Za-z0-9-]+)\s*$/;
/** What Obsidian accepts in a block id. */
const NOT_ID_CHARACTER = /[^A-Za-z0-9-]/g;
/** How long the paragraph-derived part of a new block id is. */
const ID_LENGTH = 8;
const PREFIX = 'ts-';

/** The line's block id, if it ends with one. */
export function blockIdOf(line: string): string | undefined {
  return TRAILING_BLOCK_ID.exec(line)?.[1];
}

/** The line without its trailing block id. */
export function withoutBlockId(line: string): string {
  return line.replace(TRAILING_BLOCK_ID, '');
}

/** A block id for a note: short, stable for the note, made only of allowed characters. */
export function blockIdFor(noteId: string): string {
  return PREFIX + noteId.replace(NOT_ID_CHARACTER, '-').slice(0, ID_LENGTH);
}

/** One insertion into a line. */
export interface LineEdit {
  at: number;
  text: string;
}

/**
 * The insertions that add ` link` to a line, before its block id, and give
 * the line a block id when it has none. Latest position first, so they can be
 * applied one after another without moving each other.
 */
export function linkEdits(line: string, link: string, newBlockId: string): LineEdit[] {
  const body = withoutBlockId(line).trimEnd();
  const linkEdit: LineEdit = { at: body.length, text: ` ${link}` };
  if (blockIdOf(line)) return [linkEdit];
  return [{ at: line.trimEnd().length, text: ` ^${newBlockId}` }, linkEdit];
}

/** The line with the edits applied. */
export function applyEdits(line: string, edits: LineEdit[]): string {
  return edits.reduce((text, edit) => text.slice(0, edit.at) + edit.text + text.slice(edit.at), line);
}
