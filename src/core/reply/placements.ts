import type { Note } from '../model';
import { isRecord, noteAlias, readItems, readNoteAlias } from './aliases';
import { joinContinuations } from './continuations';
import type { Entries } from './newEntries';
import { parentOf, resolveEntry } from './newEntries';

/**
 * Each note's entries: unknown ones dropped, a continuing note joined to the
 * one it continues, and only the most specific entries kept. Every note shown
 * gets a key, an empty list when it stays unfiled.
 */
export function readPlacements(
  items: unknown,
  entries: Entries,
  notes: Note[],
  dropped: string[],
): Map<string, string[]> {
  const chosen = new Map<string, string[]>(notes.map((_note, index) => [noteAlias(index), []]));
  const continues = new Map<string, string>();
  for (const item of readItems(items, 'placement', dropped)) {
    readPlacement(item, { chosen, continues, entries, dropped });
  }
  joinContinuations(chosen, continues, dropped);
  return new Map([...chosen].map(([alias, found]) => [alias, mostSpecific(alias, found, entries, dropped)]));
}

/** What reading the placements builds up, one item at a time. */
interface Reading {
  chosen: Map<string, string[]>;
  continues: Map<string, string>;
  entries: Entries;
  dropped: string[];
}

function readPlacement(item: Record<string, unknown>, reading: Reading): void {
  const alias = readNoteAlias(item.note);
  const found = reading.chosen.get(alias);
  if (!found) {
    reading.dropped.push(`placement for unknown note ${alias}`);
    return;
  }
  addEntries(found, item.entries, reading.entries, reading.dropped);
  reading.continues.set(alias, readNoteAlias(item.continues));
}

function addEntries(found: string[], values: unknown, entries: Entries, dropped: string[]): void {
  for (const value of asList(values)) {
    const alias = resolveEntry(entries, value);
    if (!alias) dropped.push(`unknown entry ${String(value)}`);
    else if (!found.includes(alias)) found.push(alias);
  }
}

// What Python's `for value in values or []` walks: a list, a string's
// characters or an object's keys; anything else reads as no entries.
function asList(values: unknown): unknown[] {
  if (Array.isArray(values)) return values;
  if (typeof values === 'string') return Array.from(values);
  return isRecord(values) ? Object.keys(values) : [];
}

/**
 * Drop an entry when one of its own sections is also chosen. A page shows a
 * note once, so a note under a page and a section of it would leave the
 * section's heading empty.
 */
function mostSpecific(note: string, found: string[], entries: Entries, dropped: string[]): string[] {
  const covered = new Set(found.flatMap((alias) => [...ancestors(alias, entries)]));
  const kept = found.filter((alias) => !covered.has(alias));
  if (kept.length < found.length) dropped.push(`${note}: a page dropped for its own section`);
  return kept;
}

function ancestors(alias: string, entries: Entries): Set<string> {
  const found = new Set<string>();
  let current = parentOf(entries, alias);
  while (current && !found.has(current)) {
    found.add(current);
    current = parentOf(entries, current);
  }
  return found;
}
