/**
 * The "Notes" part of a topic page, as plain markdown: every paragraph linked
 * to the topic, embedded by its block id, newest first, with its day. Notes
 * of the page's sections follow under one heading per section. Plain text in,
 * plain text out; the page around the part is never touched.
 */

/** One linked paragraph. */
export interface NoteRef {
  /** The note's path without `.md`, as an embed names it. */
  linkPath: string;
  blockId: string;
  /** The day it was written: the daily note's date, else the file's. */
  day: Date;
  /** Its line in the file, to keep a file's paragraphs in reading order. */
  line: number;
}

/** The notes of the page itself (no heading) or of one of its sections. */
export interface NoteGroup {
  heading?: string;
  notes: NoteRef[];
}

const START = '<!-- topic-scout:notes -->';
const END = '<!-- /topic-scout:notes -->';

/** Newest day first; within one file, in reading order. */
function byDay(a: NoteRef, b: NoteRef): number {
  return b.day.getTime() - a.day.getTime() || a.linkPath.localeCompare(b.linkPath) || a.line - b.line;
}

function noteLine(note: NoteRef, formatDay: (day: Date) => string): string {
  return `- ${formatDay(note.day)}: ![[${note.linkPath}#^${note.blockId}]]`;
}

function groupLines(group: NoteGroup, formatDay: (day: Date) => string): string[] {
  const lines = [...group.notes].sort(byDay).map((note) => noteLine(note, formatDay));
  return group.heading && lines.length > 0 ? ['', `### ${group.heading}`, ...lines] : lines;
}

/** The marked part's inner lines: the page's own notes, then each section's. */
export function notesBody(groups: NoteGroup[], formatDay: (day: Date) => string): string {
  return groups.flatMap((group) => groupLines(group, formatDay)).join('\n').trim();
}

/**
 * The page with its marked part replaced by `body`. A page without the part
 * gets it, under `heading`, right after its front matter, so the person's own
 * text stays below it.
 */
export function withNotesSection(page: string, body: string, heading: string): string {
  const block = `${START}\n${body}\n${END}`;
  const start = page.indexOf(START);
  const end = page.indexOf(END);
  if (start >= 0 && end > start) return page.slice(0, start) + block + page.slice(end + END.length);
  return insertAfterFrontMatter(page, `## ${heading}\n${block}\n`);
}

/** Front matter is `---` on the first line up to the next `---`. */
function insertAfterFrontMatter(page: string, part: string): string {
  const match = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(page);
  const cut = match ? match[0].length : 0;
  const before = page.slice(0, cut);
  const after = page.slice(cut).replace(/^\n+/, '');
  return `${before}${part}${after ? `\n${after}` : ''}`;
}

/** A daily note's date from its name (`2026-12-01`), when it is one. */
export function dayFromName(basename: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(basename);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined;
}
