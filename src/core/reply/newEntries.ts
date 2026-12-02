import type { NewTopic } from '../model';
import { oneLine } from '../text';
import type { TableOfContents } from '../toc';
import { topicNameKey } from '../topicName';
import { clean, readEntryAlias, readItems } from './aliases';

/**
 * What an entry id in the reply can point at: a shown topic or a new one.
 * `renamed` sends a new ref named like an existing entry to that entry.
 */
export interface Entries {
  toc: TableOfContents;
  proposed: Map<string, NewTopic>;
  renamed: Map<string, string>;
}

/** The entry a reply value names, after renames; undefined when unknown. */
export function resolveEntry(entries: Entries, value: unknown): string | undefined {
  const written = readEntryAlias(value);
  const alias = entries.renamed.get(written) ?? written;
  return entryExists(entries, alias) ? alias : undefined;
}

function entryExists(entries: Entries, alias: string): boolean {
  if (!alias) return false;
  return Boolean(entries.toc.topicId(alias)) || entries.proposed.has(alias);
}

/** The entry an entry sits under: a new one's checked parent, or the outline's. */
export function parentOf(entries: Entries, alias: string): string | undefined {
  const proposed = entries.proposed.get(alias);
  return proposed ? proposed.parentRef : entries.toc.parentAlias(alias);
}

/**
 * Proposed topics by ref, with refs named like an existing entry renamed to
 * it, so an existing page is never opened twice under the same name. Parents
 * are checked: unknown ones and cycles are cut.
 */
export function readNewEntries(items: unknown, toc: TableOfContents, dropped: string[]): Entries {
  const titles = existingTitles(toc);
  const entries: Entries = { toc, proposed: new Map(), renamed: new Map() };
  for (const item of readItems(items, 'new entry', dropped)) {
    const topic = newTopic(item, dropped);
    if (topic) addNewEntry(entries, topic, titles, dropped);
  }
  return withValidParents(entries, dropped);
}

function addNewEntry(entries: Entries, topic: NewTopic, titles: Map<string, string>, dropped: string[]): void {
  const skip = skipReason(entries, topic);
  if (skip) {
    dropped.push(`new entry ${topic.ref}: ${skip}`);
    return;
  }
  const existing = titles.get(topicNameKey(topic.name));
  if (existing) {
    entries.renamed.set(topic.ref, existing);
    dropped.push(`new entry ${topic.ref} "${topic.name}": named like ${existing}, filed there`);
  } else entries.proposed.set(topic.ref, topic);
}

// Only `proposed` counts as taken: a renamed ref may come again, as in the Backend.
function skipReason(entries: Entries, topic: NewTopic): string | undefined {
  if (entries.proposed.has(topic.ref)) return 'repeated ref';
  if (entries.toc.topicId(topic.ref)) return "ref is an existing entry's id";
  return undefined;
}

function newTopic(item: Record<string, unknown>, dropped: string[]): NewTopic | undefined {
  const ref = clean(item.ref);
  const name = oneLine(clean(item.title));
  if (!ref || !name) {
    dropped.push('new entry without a ref or a title');
    return undefined;
  }
  return { ref, name, description: clean(item.description), parentRef: clean(item.parent) || undefined };
}

/**
 * Title by name key → alias of the first entry that carries it. A former name
 * counts as a title: a name merged away is never created again, so a note
 * using it goes to the entry it was merged into.
 */
function existingTitles(toc: TableOfContents): Map<string, string> {
  const titles = new Map<string, string>();
  const claim = (name: string, alias: string): void => {
    const key = topicNameKey(name);
    if (!titles.has(key)) titles.set(key, alias);
  };
  for (const alias of toc.aliases()) claim(toc.topic(alias)?.name ?? '', alias);
  for (const alias of toc.aliases()) toc.formerNames(alias).forEach((name) => claim(name, alias));
  return titles;
}

/** Point parents at known entries; cut anything else, then any cycle. */
function withValidParents(entries: Entries, dropped: string[]): Entries {
  const proposed = new Map<string, NewTopic>();
  for (const [ref, topic] of entries.proposed) {
    const parentRef = topic.parentRef ? resolveEntry(entries, topic.parentRef) : undefined;
    if (topic.parentRef && !parentRef) dropped.push(`new entry ${ref}: unknown parent ${topic.parentRef}, made top-level`);
    proposed.set(ref, { ...topic, parentRef });
  }
  return { ...entries, proposed: withoutCycles(proposed, dropped) };
}

/** Cut the parent link that closes a cycle, keeping the rest of the chain. */
function withoutCycles(proposed: Map<string, NewTopic>, dropped: string[]): Map<string, NewTopic> {
  for (const [ref, topic] of proposed) {
    if (!closesCycle(ref, proposed)) continue;
    proposed.set(ref, { ...topic, parentRef: undefined });
    dropped.push(`new entry ${ref}: parent ${topic.parentRef ?? ''} closes a cycle, made top-level`);
  }
  return proposed;
}

function closesCycle(ref: string, proposed: Map<string, NewTopic>): boolean {
  const seen = new Set([ref]);
  let parent = proposed.get(ref)?.parentRef;
  while (parent !== undefined && proposed.has(parent)) {
    if (seen.has(parent)) return true;
    seen.add(parent);
    parent = proposed.get(parent)?.parentRef;
  }
  return false;
}
