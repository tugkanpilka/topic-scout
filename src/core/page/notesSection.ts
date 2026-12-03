/**
 * The "Notes" part of a topic page, as plain markdown: every paragraph linked
 * to the topic, quoted with a link to it, newest first, with its day. Notes
 * of the page's sections follow under one heading per section. Plain text in,
 * plain text out; the page around the part is never touched.
 */

import { isPluginLine, quotedLine, readQuotedLine } from './quotedLine';

/** One linked paragraph. */
export interface NoteRef {
  /** The note's path without `.md`, as an embed names it. */
  linkPath: string;
  blockId: string;
  /** The day it was written: the daily note's date, else the file's. */
  day: Date;
  /** Its line in the file, to keep a file's paragraphs in reading order. */
  line: number;
  /** Its words, as the model reads them. */
  text: string;
  /** Its words as written, links inside them kept: what the page quotes and lets the person edit. */
  words: string;
  /** The note's id within its file (the fingerprint of its words), to find its line again. */
  textKey: string;
}

/** The notes of the page itself (no heading) or of one of its sections. */
export interface NoteGroup {
  heading?: string;
  notes: NoteRef[];
}

/** The parts of a topic page the plugin writes, each between its own two markers. */
export type PagePart = 'summary' | 'notes';

const start = (part: PagePart) => `<!-- topic-scout:${part} -->`;
const end = (part: PagePart) => `<!-- /topic-scout:${part} -->`;

/** Newest day first; within one file, in reading order. */
function byDay(a: NoteRef, b: NoteRef): number {
  return b.day.getTime() - a.day.getTime() || a.linkPath.localeCompare(b.linkPath) || a.line - b.line;
}

/**
 * The paragraph's words, quoted, a link to it, and the key that ties the
 * quote to its source (see `quotedLine.ts`). A quote, not an embed: lines
 * written one under the other form one Obsidian block, and an embed would
 * show the whole block instead of the one line about this topic.
 */
function noteLine(note: NoteRef, formatDay: (day: Date) => string): string {
  return quotedLine(formatDay(note.day), note.words, `${note.linkPath}#^${note.blockId}`, note.textKey);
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
 * text stays below it; with no notes to show, it stays as it is.
 */
export function withNotesSection(page: string, body: string, heading: string): string {
  if (body === '' && !page.includes(start('notes'))) return page;
  const written = withMarkedPart(page, 'notes', body, heading);
  const own = ownLinesIn(markedPart(page, 'notes'), body);
  return own.length === 0 ? written : afterPart(written, 'notes', own);
}

/** The inside of a marked part, or '' when the page has none. */
export function markedPart(page: string, part: PagePart): string {
  const from = page.indexOf(start(part));
  const to = page.indexOf(end(part));
  return from >= 0 && to > from ? page.slice(from + start(part).length, to) : '';
}

/**
 * Lines the person wrote inside the "Notes" part: not a quote, not a section
 * heading, not blank. They are kept, moved just below the part, so a refresh
 * never loses them. A quote that was damaged (its hidden id broken off, or its
 * link rewritten when the note moved) still points at its note's block: the
 * fresh quote replaces it, so it is not kept as a copy.
 */
function ownLinesIn(part: string, body: string): string[] {
  const blocks = body.split('\n').flatMap((line) => blockOf(readQuotedLine(line)?.target));
  const isBrokenQuote = (line: string) => blocks.some((block) => line.includes(`${block}|`));
  return part.split('\n').filter((line) => line.trim() !== '' && !isPluginLine(line) && !/^#{3}\s/.test(line) && !isBrokenQuote(line));
}

/** `2026-12-20#^ts-05a1ddc6` for `Edge/Old/2026-12-20#^ts-05a1ddc6`: the note's name and block, wherever it moved. */
function blockOf(target: string | undefined): string[] {
  return target?.includes('#^') ? [target.split('/').pop() ?? target] : [];
}

function afterPart(page: string, part: PagePart, lines: string[]): string {
  const cut = page.indexOf(end(part)) + end(part).length;
  return `${page.slice(0, cut)}\n${lines.join('\n')}${page.slice(cut)}`;
}

/**
 * The page with one marked part replaced by `body`, or added right after the
 * front matter (under `heading` when given) when the page has none yet.
 */
export function withMarkedPart(page: string, part: PagePart, body: string, heading?: string): string {
  const block = `${start(part)}\n${body}\n${end(part)}`;
  const from = page.indexOf(start(part));
  const to = page.indexOf(end(part));
  if (from >= 0 && to > from) return page.slice(0, from) + block + page.slice(to + end(part).length);
  return insertAfterFrontMatter(page, `${heading ? `## ${heading}\n` : ''}${block}\n`);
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
