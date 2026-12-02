/**
 * The words the core speaks. Plain data only: no host, no model, no clock.
 *
 * These mirror the Backend's placement records (`placement/dtos.py`), cut down
 * to what the model needs to see and what a person is shown.
 */

export type NoteKind = 'paragraph' | 'list item' | 'task';

/** One paragraph, list item or task of a document, in reading order. */
export interface Note {
  /** Given by the host. In Obsidian, the fingerprint of the paragraph's words. */
  id: string;
  /** The words on one line, without the links the plugin added at the end. */
  text: string;
  kind: NoteKind;
  /** The heading the note sits under, if any. */
  heading?: string;
  /** The topics the note links to today. */
  topicIds: string[];
}

/**
 * `decide`: a changed note the model is asked about, and the only kind that
 * can get a suggestion. `context`: a note just above it, sent so the model can
 * tell what a line like "Agreed, we start in January." continues.
 */
export type NoteRole = 'decide' | 'context';

/** A note as it goes into one run. Backend: `NoteToPlace`. */
export interface NoteToPlace extends Note {
  role: NoteRole;
}

/** A topic page, as much of it as the model needs. */
export interface Topic {
  id: string;
  name: string;
  /** One sentence: what the subject is and what identifies it. */
  description: string;
  parentId?: string;
  /** Other names the topic answers to (Obsidian `aliases`). */
  formerNames: string[];
}

/** A topic the model proposes, as written in its reply. */
export interface NewTopic {
  /** The model's ref, like `new1`. */
  ref: string;
  name: string;
  description: string;
  /** An existing entry's alias (`t4`) or another new topic's ref. */
  parentRef?: string;
}

/**
 * The model's reply, checked against what it was shown. Backend:
 * `PlacementDecision`, plus `dropped`.
 */
export interface Decision {
  /** Note alias (`n1`) → entry aliases (`t4`) and new refs (`new1`). */
  targets: Map<string, string[]>;
  /** Every new topic here is used by a note, directly or as a parent. */
  newTopics: NewTopic[];
  /** What was thrown away and why, for the run's trace. */
  dropped: string[];
}

/** Where a suggestion points: a page that exists, or one to open. */
export type TopicRef =
  | { kind: 'existing'; topicId: string; name: string }
  | { kind: 'new'; name: string; description: string; parent?: TopicRef };

/** One "Maybe: Link to Ayşe" line. */
export interface Suggestion {
  noteId: string;
  target: TopicRef;
}

/**
 * What the plugin remembers about past suggestions, as `noteId|topic name key`
 * pairs (see `memoryKey`). A pair in either list is never suggested again:
 * declined ones because the person said "Not This", accepted ones because the
 * link is there or the person removed it.
 */
export interface MemorySnapshot {
  declined: string[];
  accepted: string[];
}

/** The request one run sends to a language model. */
export interface PromptRequest {
  system: string;
  prompt: string;
  /** A JSON Schema the reply must follow. */
  schema: Record<string, unknown>;
}

/** One note shown on a topic page, oldest first. `sectionId` is the section it is filed under, absent when filed on the page itself. */
export interface PageNote { id: string; day?: string; text: string; sectionId?: string }
/** A topic page as the page editor and the summary see it. */
export interface PageView { topic: Topic; sections: Topic[]; notes: PageNote[] }
/** A new section the editor proposes under the page, with the notes that move into it. */
export interface SectionPlan { name: string; description: string; noteIds: string[] }
export interface PageEditPlan { newSections: SectionPlan[]; dropped: string[] }
/** One summary sentence and the notes it rests on. */
export interface SummarySentence { text: string; noteIds: string[] }
export interface PageSummary { paragraphs: SummarySentence[][]; dropped: string[] }
