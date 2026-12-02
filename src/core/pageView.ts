import type { PageNote, PageView, Topic } from './model';
import { noteAlias } from './reply/aliases';
import { TableOfContents } from './toc';

/** A note of the page under its prompt alias (`n1`). */
export interface AliasedNote {
  alias: string;
  note: PageNote;
}

/** The page or one of its sections: its alias (`t1`), depth (0 for the page) and the notes filed directly there. */
export interface PageEntry {
  alias: string;
  topic: Topic;
  depth: number;
  notes: AliasedNote[];
}

/** A page as the model reads it, and the way back from its aliases to ids. */
export interface AliasedPage {
  entries: PageEntry[];
  /** Note alias → note id. */
  noteIds: Map<string, string>;
}

/** Spaces each outline level is indented by, as in the Backend's views. */
export const INDENT = '  ';
/** Where a note line sits below its entry's line. */
export const NOTE_INDENT = '    ';

/**
 * The page with short aliases, so the model never copies an id. Backend:
 * `editor/view.WikiView` and `topic_summaries/aliased_page.AliasedPage`.
 *
 * The page is `t1` and its sections follow in tree order; a section whose
 * parent is not shown hangs under the page, so none is lost. Notes get `n1`,
 * `n2`, … in the order they are shown: entry by entry, oldest first within
 * one. A note filed under an unknown section counts as filed on the page, and
 * a note with no words is left out: it says nothing to edit or sum up.
 */
export function aliasPage(view: PageView): AliasedPage {
  const toc = new TableOfContents(pageTopics(view));
  const filed = notesByEntry(view, toc);
  const noteIds = new Map<string, string>();
  const entries = toc.aliases().map((alias) => {
    const first = noteIds.size;
    const notes = (filed.get(alias) ?? []).map((note, index) => ({ alias: noteAlias(first + index), note }));
    notes.forEach((aliased) => noteIds.set(aliased.alias, aliased.note.id));
    return { alias, topic: toc.topic(alias) as Topic, depth: depthOf(alias, toc), notes };
  });
  return { entries, noteIds };
}

/** `[n3] (2026-05-01) the note's text`, or `(undated)` for a note without a day. */
export function noteLine(aliased: AliasedNote): string {
  return `[${aliased.alias}] (${aliased.note.day ?? 'undated'}) ${aliased.note.text}`;
}

/** The page at the root, then each section with its parent pointed inside the page. */
function pageTopics(view: PageView): Topic[] {
  const page = { ...view.topic, parentId: undefined };
  const sections = view.sections.filter((section) => section.id !== page.id);
  const ids = new Set(sections.map((section) => section.id));
  const inside = (parentId?: string): boolean => parentId === page.id || (parentId !== undefined && ids.has(parentId));
  return [page, ...sections.map((section) => (inside(section.parentId) ? section : { ...section, parentId: page.id }))];
}

/** The notes with words, by the alias of the entry they are filed on. */
function notesByEntry(view: PageView, toc: TableOfContents): Map<string, PageNote[]> {
  const byEntry = new Map<string, PageNote[]>();
  for (const note of view.notes.filter((shown) => shown.text.trim())) {
    const alias = (note.sectionId && toc.aliasOf(note.sectionId)) || 't1';
    byEntry.set(alias, [...(byEntry.get(alias) ?? []), note]);
  }
  return byEntry;
}

/** How many entries sit above this one: 0 for the page. */
function depthOf(alias: string, toc: TableOfContents): number {
  let depth = 0;
  for (let parent = toc.parentAlias(alias); parent; parent = toc.parentAlias(parent)) depth += 1;
  return depth;
}
