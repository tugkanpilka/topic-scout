import type { Decision, MemorySnapshot, Suggestion, Topic, TopicRef } from '../core/model';
import { buildPrompt } from '../core/prompt';
import { parseDecision } from '../core/reply';
import { selectNotes } from '../core/selectNotes';
import { memoryKey, toSuggestions } from '../core/suggestions';
import { TableOfContents } from '../core/toc';
import { topicNameKey } from '../core/topicName';
import { LlmError, WorkspaceError } from './errors';
import type { LanguageModel, Memory, Workspace } from './ports';
import type { RunTrace, TraceLog } from './trace';

export interface SuggesterPorts {
  workspace: Workspace;
  model: LanguageModel;
  memory: Memory;
}

/**
 * The three things a person does: get suggestions, accept one, decline one.
 *
 * `suggest` runs: read notes → select (changed + 3 above) → list topics →
 * table of contents → prompt → model → check the reply → suggestions minus
 * memory → read notes again and keep only notes whose words did not change
 * meanwhile (Backend: `staleness_guard.py`). Every step lands on a `RunTrace`.
 * Pending suggestions are returned, never stored.
 */
export class Suggester {
  constructor(
    private readonly ports: SuggesterPorts,
    private readonly traces: TraceLog,
  ) {}

  /** Suggestions for the changed notes. Fails with `LlmError` or `WorkspaceError`. */
  async suggest(documentId: string, changedNoteIds: string[]): Promise<Suggestion[]> {
    const run = this.traces.begin(documentId);
    try {
      return await this.run(run, changedNoteIds);
    } catch (error) {
      run.error = traceErrorOf(error);
      run.outcome = 'error';
      this.traces.step(run, 'error', run.error);
      throw error;
    }
  }

  /**
   * Opens the topic page when it is new (its new parents first, an existing
   * page of the same name under the same parent reused), writes the link, and
   * remembers the pair as accepted.
   */
  async accept(documentId: string, suggestion: Suggestion): Promise<void> {
    const topics = await this.ports.workspace.listTopics();
    const topicId = await this.topicIdOf(suggestion.target, topics);
    await this.ports.workspace.link(documentId, suggestion.noteId, topicId);
    await this.remember('accepted', suggestion);
  }

  /** "Not This": remembers the pair so it is never suggested again. */
  decline(suggestion: Suggestion): Promise<void> {
    return this.remember('declined', suggestion);
  }

  /** The run from the notes to the suggestions still worth showing. */
  private async run(run: RunTrace, changedNoteIds: string[]): Promise<Suggestion[]> {
    const notes = await this.ports.workspace.readNotes(run.documentId);
    run.notes = selectNotes(notes, new Set(changedNoteIds));
    this.traces.step(run, 'notes', run.notes);
    if (!run.notes.some((note) => note.role === 'decide')) return this.finish(run, [], 'empty');
    return this.keepUnchanged(run, await this.found(run));
  }

  /** The reply as suggestions, the checked-away parts and memory left out. */
  private async found(run: RunTrace): Promise<Suggestion[]> {
    const toc = new TableOfContents(await this.ports.workspace.listTopics());
    const decision = await this.decide(run, toc);
    run.dropped = decision.dropped;
    this.traces.step(run, 'dropped', decision.dropped);
    const found = toSuggestions(decision, run.notes, toc, await this.ports.memory.load());
    this.traces.step(run, 'suggestions', found);
    return found;
  }

  /** Asks the model and keeps what makes sense of its reply. */
  private async decide(run: RunTrace, toc: TableOfContents): Promise<Decision> {
    const request = buildPrompt(toc, run.notes);
    run.prompt = request.prompt;
    this.traces.step(run, 'prompt', request.prompt);
    run.rawReply = await this.ports.model.generateJson(request);
    this.traces.step(run, 'reply', run.rawReply);
    return parseDecision(run.rawReply, toc, run.notes);
  }

  /**
   * A note's id is the fingerprint of its words, so a note edited while the
   * model was thinking has a new id: its suggestions were for words now gone.
   */
  private async keepUnchanged(run: RunTrace, found: Suggestion[]): Promise<Suggestion[]> {
    if (found.length === 0) return this.finish(run, [], 'empty');
    const notes = await this.ports.workspace.readNotes(run.documentId);
    const ids = new Set(notes.map((note) => note.id));
    const kept = found.filter((suggestion) => ids.has(suggestion.noteId));
    return this.finish(run, kept, kept.length === 0 ? 'stale' : 'shown');
  }

  private finish(run: RunTrace, suggestions: Suggestion[], outcome: RunTrace['outcome']): Suggestion[] {
    run.suggestions = suggestions;
    run.outcome = outcome;
    this.traces.step(run, outcome, suggestions);
    return suggestions;
  }

  /**
   * The page a suggestion points to, opened if it is new. A page of the same
   * name under the same parent is reused, so accepting twice opens one page.
   */
  private async topicIdOf(target: TopicRef, topics: Topic[]): Promise<string> {
    if (target.kind === 'existing') return target.topicId;
    const parentId = target.parent ? await this.topicIdOf(target.parent, topics) : undefined;
    const same = topics.find((topic) => isSamePage(topic, target.name, parentId));
    if (same) return same.id;
    const fields = { name: target.name, description: target.description };
    const id = await this.ports.workspace.createTopic(fields, parentId);
    topics.push({ ...fields, id, parentId, formerNames: [] });
    return id;
  }

  /** Adds the pair to one of memory's lists, once. */
  private async remember(list: keyof MemorySnapshot, suggestion: Suggestion): Promise<void> {
    const { memory } = this.ports;
    const snapshot = await memory.load();
    const key = memoryKey(suggestion.noteId, suggestion.target.name);
    if (snapshot[list].includes(key)) return;
    await memory.save({ ...snapshot, [list]: [...snapshot[list], key] });
  }
}

function isSamePage(topic: Topic, name: string, parentId: string | undefined): boolean {
  return topicNameKey(topic.name) === topicNameKey(name) && topic.parentId === parentId;
}

/** What the trace keeps of a failure: the port's error kind, else `unknown`. */
function traceErrorOf(error: unknown): NonNullable<RunTrace['error']> {
  if (error instanceof LlmError || error instanceof WorkspaceError) {
    return { kind: error.kind, message: error.message };
  }
  return { kind: 'unknown', message: error instanceof Error ? error.message : String(error) };
}
