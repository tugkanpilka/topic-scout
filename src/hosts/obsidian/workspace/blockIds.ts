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

/** One insertion into one line. */
export interface LineEdit {
  line: number;
  at: number;
  text: string;
}

/**
 * The insertions that add ` link` to the note's line (before a block id it
 * may already end with) and give its markdown block a block id on the
 * block's last line when it has none. Later positions come first, so each
 * applies without moving the next.
 */
export function linkEdits(lines: string[], place: { line: number; end: number }, link: string, newBlockId: string): LineEdit[] {
  const noteLine = lines[place.line] ?? '';
  const linkEdit: LineEdit = { line: place.line, at: withoutBlockId(noteLine).trimEnd().length, text: ` ${link}` };
  const endLine = lines[place.end] ?? '';
  if (blockIdOf(endLine)) return [linkEdit];
  const idEdit: LineEdit = { line: place.end, at: endLine.trimEnd().length, text: ` ^${newBlockId}` };
  return place.end === place.line ? [idEdit, linkEdit] : [linkEdit, idEdit];
}

/** The line with one edit applied. */
export function applyEdit(line: string, edit: LineEdit): string {
  return line.slice(0, edit.at) + edit.text + line.slice(edit.at);
}
