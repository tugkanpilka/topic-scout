import type { EditorView } from '@codemirror/view';
import { Notice } from 'obsidian';
import type { TFile } from 'obsidian';

import { LlmError } from '../../app/errors';
import { splitByPolicy } from '../../core/autoLink';
import type { AutoLinkPolicy } from '../../core/autoLink';
import type { Suggester } from '../../app/suggester';
import type { Suggestion } from '../../core/model';
import { addSuggestions, removeSuggestion, shownAt } from './editor/maybeLine';
import type { ShownSuggestion } from './editor/maybeLine';
import { fileOfView } from './editor/trigger';
import { errorKindOf } from './i18n';
import type { Strings } from './i18n';
import type { Status } from './status';
import { lineOfNote } from './workspace/paragraphs';

/** What the runner needs from the workspace: only the host's own helpers. */
export interface RunnerWorkspace {
  noteIdsAt(documentId: string, lines: number[]): Promise<string[]>;
  isTopicPage(documentId: string): boolean;
}

export interface RunnerParts {
  workspace: RunnerWorkspace;
  suggester: Pick<Suggester, 'suggest' | 'accept' | 'decline'>;
  status: Status;
  strings: Strings;
  /** Read on each pause, so a key typed into the settings counts at once. */
  apiKey: () => string;
  /** Whether the chosen service can be asked now: it has a key, or needs none. */
  isReady: () => boolean;
  /** Read on each run, so a changed setting counts at once. */
  policy: () => AutoLinkPolicy;
}

/** Lines waiting for their file's run, and the editor they were written in. */
interface Job {
  view: EditorView;
  lines: Set<number>;
}

/**
 * The flow between the editor and the `Suggester`, so `main.ts` stays wiring
 * only. One run per file at a time: lines written meanwhile wait and go in
 * the next run together, so a slow answer never piles up requests.
 */
export class Runner {
  private readonly waiting = new Map<string, Job>();
  private readonly running = new Set<string>();
  private toldNoKey = false;
  private toldBadKey: string | undefined;

  constructor(private readonly parts: RunnerParts) {}

  /** The writer paused on these lines of `file` (0-based). */
  onPause(file: TFile | null, view: EditorView, lines: number[]): void {
    if (!file || !this.mayRun(file.path)) return;
    const job = this.waiting.get(file.path);
    this.waiting.set(file.path, { view, lines: new Set([...(job?.lines ?? []), ...lines]) });
    if (!this.running.has(file.path)) void this.drain(file.path);
  }

  /** "Link to Ayşe": the link written, then its caption taken away. */
  async accept(view: EditorView, suggestion: Suggestion): Promise<void> {
    const path = fileOfView(view)?.path;
    if (!path) return;
    try {
      await this.parts.suggester.accept(path, suggestion);
      view.dispatch({ effects: removeSuggestion.of(suggestion) });
    } catch (error) {
      this.fail(error);
    }
  }

  /** "Not This": remembered, then its caption taken away. */
  async decline(view: EditorView, suggestion: Suggestion): Promise<void> {
    try {
      await this.parts.suggester.decline(suggestion);
      view.dispatch({ effects: removeSuggestion.of(suggestion) });
    } catch (error) {
      this.fail(error);
    }
  }

  /** Topic pages are never looked at in v1; without a key, say once where to add one. */
  private mayRun(path: string): boolean {
    if (this.parts.workspace.isTopicPage(path)) return false;
    if (this.parts.isReady()) return true;
    if (!this.toldNoKey) new Notice(this.parts.strings.noKeyNotice);
    this.toldNoKey = true;
    return false;
  }

  private async drain(path: string): Promise<void> {
    this.running.add(path);
    try {
      for (let job = this.take(path); job; job = this.take(path)) await this.run(path, job);
    } finally {
      this.running.delete(path);
    }
  }

  private take(path: string): Job | undefined {
    const job = this.waiting.get(path);
    this.waiting.delete(path);
    return job;
  }

  private async run(path: string, job: Job): Promise<void> {
    const { workspace, suggester, status } = this.parts;
    status.working();
    try {
      const noteIds = await workspace.noteIdsAt(path, [...job.lines]);
      if (noteIds.length > 0) await this.handle(path, job.view, await suggester.suggest(path, noteIds));
    } catch (error) {
      this.fail(error);
    } finally {
      status.idle();
    }
  }

  /** Suggestions the person allows are written at once; the rest become "Maybe" lines. */
  private async handle(path: string, view: EditorView, suggestions: Suggestion[]): Promise<void> {
    const { write, show } = splitByPolicy(suggestions, this.parts.policy());
    for (const suggestion of write) {
      await this.parts.suggester.accept(path, suggestion);
      this.parts.status.flash(this.parts.strings.linkedTo(suggestion.target.name));
    }
    this.show(path, view, show);
  }

  /**
   * Each suggestion under the line its note is on now. Skipped when the
   * editor shows another file by now (Obsidian reuses editors), or when the
   * note's words changed while the model was thinking.
   */
  private show(path: string, view: EditorView, suggestions: Suggestion[]): void {
    if (suggestions.length === 0 || fileOfView(view)?.path !== path) return;
    const doc = view.state.doc;
    const markdown = doc.toString();
    const items = suggestions.flatMap((suggestion): ShownSuggestion[] => {
      const line = lineOfNote(markdown, suggestion.noteId);
      return line === undefined ? [] : [shownAt(doc, line, suggestion, this.parts.strings.linkTo(suggestion.target.name))];
    });
    if (items.length > 0) view.dispatch({ effects: addSuggestions.of(items) });
  }

  /** One sentence on the status bar; a refused key also gets one notice per key typed. */
  private fail(error: unknown): void {
    const kind = errorKindOf(error);
    const sentence = this.parts.strings.errors[kind];
    this.parts.status.error(kind, sentence);
    if (kind === 'unknown') console.error('[topic-scout]', error);
    if (!(error instanceof LlmError) || kind !== 'auth' || this.toldBadKey === this.parts.apiKey()) return;
    this.toldBadKey = this.parts.apiKey();
    new Notice(sentence);
  }
}
