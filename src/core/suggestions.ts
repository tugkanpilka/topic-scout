import type { Decision, MemorySnapshot, NewTopic, NoteToPlace, Suggestion, TopicRef } from './model';
import { noteAlias } from './reply/aliases';
import type { TableOfContents } from './toc';
import { topicNameKey } from './topicName';

/** How memory names one suggestion: the note's id and the topic's name key. */
export function memoryKey(noteId: string, topicName: string): string {
  return `${noteId}|${topicNameKey(topicName)}`;
}

/** What turning an alias into a `TopicRef` needs to look up. */
interface Lookup {
  toc: TableOfContents;
  newByRef: Map<string, NewTopic>;
}

/**
 * The decision as "Maybe: Link to …" lines, for `decide` notes only. A topic
 * the note already links to, or one memory holds for that note (declined or
 * accepted before), is left out. A new topic's parent chain comes along as
 * `TopicRef.parent`. Backend: `matching/persistence/declined_link_filter.py`.
 */
export function toSuggestions(
  decision: Decision,
  notes: NoteToPlace[],
  toc: TableOfContents,
  memory: MemorySnapshot,
): Suggestion[] {
  const lookup: Lookup = { toc, newByRef: new Map(decision.newTopics.map((topic) => [topic.ref, topic])) };
  const remembered = new Set([...memory.declined, ...memory.accepted]);
  return notes.flatMap((note, index) =>
    note.role === 'decide' ? noteSuggestions(note, decision.targets.get(noteAlias(index)) ?? [], lookup, remembered) : [],
  );
}

/** One note's targets as suggestions, minus links it has and pairs memory holds. */
function noteSuggestions(note: NoteToPlace, aliases: string[], lookup: Lookup, remembered: Set<string>): Suggestion[] {
  return aliases
    .map((alias) => topicRef(alias, lookup, new Set()))
    .filter((target): target is TopicRef => target !== undefined && isNewTo(note, target, remembered))
    .map((target) => ({ noteId: note.id, target }));
}

/** False when the note links to the topic already or memory holds the pair. */
function isNewTo(note: NoteToPlace, target: TopicRef, remembered: Set<string>): boolean {
  if (target.kind === 'existing' && note.topicIds.includes(target.topicId)) return false;
  return !remembered.has(memoryKey(note.id, target.name));
}

/** An entry alias or new ref as a `TopicRef`; undefined when it names nothing. */
function topicRef(alias: string, lookup: Lookup, seen: Set<string>): TopicRef | undefined {
  const topic = lookup.toc.topic(alias);
  if (topic) return { kind: 'existing', topicId: topic.id, name: topic.name };
  const created = lookup.newByRef.get(alias);
  if (!created || seen.has(alias)) return undefined;
  seen.add(alias);
  const parent = created.parentRef ? topicRef(created.parentRef, lookup, seen) : undefined;
  return { kind: 'new', name: created.name, description: created.description, ...(parent ? { parent } : {}) };
}
