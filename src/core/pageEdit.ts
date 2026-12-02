import instruction from '../../shared/editor/editor-instruction.md';
import schema from '../../shared/editor/editor-schema.json';
import type { PageEditPlan, PageView, PromptRequest, SectionPlan } from './model';
import type { AliasedPage, PageEntry } from './pageView';
import { aliasPage, INDENT, NOTE_INDENT, noteLine } from './pageView';
import { clean, isRecord, readEntryAlias, readItems, readNoteAlias } from './reply/aliases';
import { oneLine } from './text';
import { topicNameKey } from './topicName';

/** Backend `editor/reply.MIN_SECTION_NOTES`: fewer notes are no sub-subject. */
export const MIN_SECTION_NOTES = 3;
/** Backend `MIN_NOTES_LEFT`: the entry keeps notes about its subject as a whole. */
export const MIN_NOTES_LEFT = 2;
/**
 * The deepest entry a new section may open under: 0 is the page, 1 its
 * sections. Backend `MAX_DEPTH` (3, counted from 1): a page, its sections and
 * theirs, like a title and two levels of headings.
 */
export const MAX_PARENT_DEPTH = 1;
/** Why a merge or a move the model asked for is thrown away. */
export const ONLY_NEW_SECTIONS = 'only new sections are applied in this plugin';

/**
 * The editor's request for one page: the shared instruction, the shared
 * schema, and `## The wiki` with the page as the Backend editor's view renders
 * it (`editor/view.WikiView.render`): the page and its sections as an outline
 * (`- [t2] Name — description (4 notes here)`), each note under the entry it
 * is filed on (`[n1] (2026-05-01) text`). Every note of the page is listed,
 * since the person asked about this page.
 */
export function buildPageEditPrompt(view: PageView): PromptRequest {
  const lines = aliasPage(view).entries.flatMap(entryLines);
  return { system: instruction, prompt: `## The wiki\n${lines.join('\n')}`, schema };
}

function entryLines(entry: PageEntry): string[] {
  const indent = INDENT.repeat(entry.depth);
  const description = entry.topic.description.trim();
  const about = description ? ` — ${description}` : '';
  const count = entry.notes.length;
  const head = `${indent}- [${entry.alias}] ${entry.topic.name}${about} (${count} note${count === 1 ? '' : 's'} here)`;
  return [head, ...entry.notes.map((note) => `${indent}${NOTE_INDENT}${noteLine(note)}`)];
}

/**
 * Read the editor's reply for one page, keeping only new sections that are
 * safe. Backend: `editor/reply.parse_edit`, cut down to new sections; merges
 * and moves reach across pages, so they are listed in `dropped`.
 *
 * A section is kept when it opens under the page or one of its sections (at
 * most two levels deep), has a name that is neither the page's nor another
 * section's, and takes `MIN_SECTION_NOTES` notes filed directly on that entry,
 * leaving it `MIN_NOTES_LEFT`. Every note of a plan is filed on the same entry,
 * so a plan's parent is the entry its notes sit on today (`PageNote.sectionId`,
 * absent for the page). Never throws: what is thrown away is in `dropped`.
 */
export function parsePageEdit(raw: unknown, view: PageView): PageEditPlan {
  const dropped: string[] = [];
  if (!isRecord(raw)) dropped.push('reply is not an object');
  const reply = isRecord(raw) ? raw : {};
  readItems(reply.merges, 'merge', dropped).forEach(() => dropped.push(`merge: ${ONLY_NEW_SECTIONS}`));
  readItems(reply.moves, 'move', dropped).forEach(() => dropped.push(`move: ${ONLY_NEW_SECTIONS}`));
  const reading = newReading(aliasPage(view), dropped);
  readItems(reply.new_sections, 'new section', dropped).forEach((item) => readSection(item, reading));
  return { newSections: reading.found, dropped };
}

/** What reading the new sections builds up, one item at a time. */
interface Reading {
  page: AliasedPage;
  /** Name keys a new section may not take: the page's, its sections', earlier plans'. */
  names: Set<string>;
  /** Note aliases an earlier plan already took. */
  used: Set<string>;
  /** Entry alias → how many of its notes earlier plans took. */
  taken: Map<string, number>;
  found: SectionPlan[];
  dropped: string[];
}

function newReading(page: AliasedPage, dropped: string[]): Reading {
  const names = page.entries.flatMap((entry) => [entry.topic.name, ...entry.topic.formerNames]);
  return { page, names: new Set(names.map(topicNameKey)), used: new Set(), taken: new Map(), found: [], dropped };
}

function readSection(item: Record<string, unknown>, reading: Reading): void {
  const entry = reading.page.entries.find((shown) => shown.alias === readEntryAlias(item.under));
  const name = oneLine(clean(item.title));
  const notes = entry ? sectionNotes(item.notes, entry, reading) : [];
  const skip = skipReason(entry, name, notes, reading);
  if (skip || !entry) {
    reading.dropped.push(`new section "${name}" under ${clean(item.under)}: ${skip}`);
    return;
  }
  keep(reading, entry, { name, description: clean(item.description), noteIds: notes });
}

function skipReason(entry: PageEntry | undefined, name: string, notes: string[], reading: Reading): string | undefined {
  if (!entry) return 'not the page or one of its sections';
  if (entry.depth > MAX_PARENT_DEPTH) return 'a page goes at most two levels of sections deep';
  if (!name) return 'no name';
  if (reading.names.has(topicNameKey(name))) return 'named like the page or another section';
  return notesReason(entry, notes, reading);
}

function notesReason(entry: PageEntry, notes: string[], reading: Reading): string | undefined {
  if (notes.length < MIN_SECTION_NOTES) return `fewer than ${MIN_SECTION_NOTES} of its notes`;
  return leavesEnough(entry, notes, reading) ? undefined : `leaves fewer than ${MIN_NOTES_LEFT} notes on the entry`;
}

function leavesEnough(entry: PageEntry, notes: string[], reading: Reading): boolean {
  const taken = (reading.taken.get(entry.alias) ?? 0) + notes.length;
  return entry.notes.length - taken >= MIN_NOTES_LEFT;
}

/** The plan's note aliases (still aliases), now taken from the entry. */
function keep(reading: Reading, entry: PageEntry, plan: SectionPlan): void {
  plan.noteIds.forEach((alias) => reading.used.add(alias));
  reading.taken.set(entry.alias, (reading.taken.get(entry.alias) ?? 0) + plan.noteIds.length);
  reading.names.add(topicNameKey(plan.name));
  const noteIds = plan.noteIds.map((alias) => reading.page.noteIds.get(alias) as string);
  reading.found.push({ ...plan, noteIds });
}

/**
 * The aliases of notes filed directly on the entry, each once and never one an
 * earlier plan took. Unknown ones and notes filed elsewhere are listed in `dropped`.
 */
function sectionNotes(values: unknown, entry: PageEntry, reading: Reading): string[] {
  const own = new Set(entry.notes.map((note) => note.alias));
  const found: string[] = [];
  for (const value of Array.isArray(values) ? values : []) {
    const alias = readNoteAlias(value);
    if (!own.has(alias)) reading.dropped.push(`note ${alias}: not filed directly on ${entry.alias}`);
    else if (!found.includes(alias) && !reading.used.has(alias)) found.push(alias);
  }
  return found;
}
