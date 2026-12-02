import { Transaction } from '@codemirror/state';
import type { Extension } from '@codemirror/state';
import { ViewPlugin } from '@codemirror/view';
import type { EditorView, PluginValue, ViewUpdate } from '@codemirror/view';
import { editorInfoField } from 'obsidian';
import type { TFile } from 'obsidian';

import { carryChanges, changedLines, isChangedLine, recordChanges } from './changedLines';
import type { ChangedRange } from './changedLines';

/** How long the writer must stop typing before the changed lines are looked at. */
export const PAUSE_MS = 10_000;

/** Called with the file, its editor and the 0-based lines edited since the last call. */
export type PauseHandler = (file: TFile, view: EditorView, lines: number[]) => void;

/**
 * The file an editor shows. Obsidian reuses one editor when a tab opens
 * another file, so this is read each time, never kept.
 */
export function fileOfView(view: EditorView): TFile | null {
  return view.state.field(editorInfoField, false)?.file ?? null;
}

/**
 * Watches one editor for a pause: a line is looked at once the writer is
 * done with it, never while a sentence is half written. That is either
 * `PAUSE_MS` after the last edit, or at once when the caret leaves the edited
 * lines (the writer moved on).
 */
class PauseWatcher implements PluginValue {
  private ranges: ChangedRange[] = [];
  private timer: number | undefined;

  constructor(
    private readonly view: EditorView,
    private readonly onPause: PauseHandler,
  ) {}

  update(update: ViewUpdate): void {
    if (update.docChanged) {
      this.recordEdits(update.transactions);
    } else if (update.selectionSet && this.caretLeftChanges()) {
      this.fire();
    }
  }

  destroy(): void {
    window.clearTimeout(this.timer);
  }

  /**
   * Only the writer's own edits count. A file reloaded from disk or a link
   * the plugin appended is carried along but never starts a run by itself.
   */
  private recordEdits(transactions: readonly Transaction[]): void {
    for (const tr of transactions) {
      if (!tr.docChanged) continue;
      const own = tr.annotation(Transaction.userEvent) !== undefined;
      this.ranges = own ? recordChanges(this.ranges, tr.changes) : carryChanges(this.ranges, tr.changes);
      if (own) this.restartTimer();
    }
  }

  private caretLeftChanges(): boolean {
    if (this.ranges.length === 0) return false;
    const { doc, selection } = this.view.state;
    const line = doc.lineAt(selection.main.head).number - 1;
    return !isChangedLine(this.ranges, doc, line);
  }

  private restartTimer(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.fire(), PAUSE_MS);
  }

  private fire(): void {
    window.clearTimeout(this.timer);
    const lines = changedLines(this.ranges, this.view.state.doc);
    this.ranges = [];
    const file = fileOfView(this.view);
    if (file && lines.length > 0) this.onPause(file, this.view, lines);
  }
}

/** The editor extension: one `PauseWatcher` per open editor. */
export function pauseTrigger(onPause: PauseHandler): Extension {
  return ViewPlugin.define((view) => new PauseWatcher(view, onPause));
}
