import type { MemorySnapshot, Note, PromptRequest, Topic } from '../core/model';

/**
 * The application's three doors to the outside. Each says what is needed,
 * never how: an adapter fills it with one tool (Gemini, an Obsidian vault).
 */

/** A language model: Gemini today, any other one tomorrow. */
export interface LanguageModel {
  /** The reply as parsed JSON. Fails only with `LlmError`. */
  generateJson(request: PromptRequest): Promise<unknown>;
}

/** Where notes and topics live: an Obsidian vault, a Logseq graph. */
export interface Workspace {
  /** A document's notes, in reading order. Fails with `WorkspaceError`. */
  readNotes(documentId: string): Promise<Note[]>;
  /** Every topic page. */
  listTopics(): Promise<Topic[]>;
  /** Opens a topic page under `parentId` (or at the top) and returns its id. */
  createTopic(topic: { name: string; description: string }, parentId?: string): Promise<string>;
  /** Links the note to the topic. Fails with `WorkspaceError('stale')` when the note is gone. */
  link(documentId: string, noteId: string, topicId: string): Promise<void>;
}

/** What the plugin remembers between runs and restarts. */
export interface Memory {
  load(): Promise<MemorySnapshot>;
  save(snapshot: MemorySnapshot): Promise<void>;
}
