import type { App, Editor, TFile } from 'obsidian';
import { MarkdownView } from 'obsidian';

import { lineOfNote } from './paragraphs';

/**
 * The one place that decides where a change to a file goes. An open file's
 * newest text lives in its editor (maybe not saved yet), so a change goes
 * there, keeping the person's cursor and undo history. A closed file is
 * changed on disk with `vault.process`.
 */
export interface FileChange {
  inEditor: (editor: Editor) => void;
  inText: (text: string) => string;
}

/**
 * The editor showing this file, when it is open for editing. A file open in
 * reading view counts as closed: its hidden editor's changes are not saved,
 * so the change goes to disk and the view follows.
 */
export function openEditorOf(app: App, path: string): Editor | undefined {
  for (const leaf of app.workspace.getLeavesOfType('markdown')) {
    const view = leaf.view;
    if (view instanceof MarkdownView && view.file?.path === path && view.getMode() === 'source') return view.editor;
  }
  return undefined;
}

/** What the file says now: the open editor's text, else the vault's. */
export async function currentText(app: App, file: TFile): Promise<string> {
  const editor = openEditorOf(app, file.path);
  return editor ? editor.getValue() : app.vault.cachedRead(file);
}

export async function changeFile(app: App, file: TFile, change: FileChange): Promise<void> {
  const editor = openEditorOf(app, file.path);
  if (editor) change.inEditor(editor);
  else await app.vault.process(file, change.inText);
}

/**
 * Changes the note's line, found by its key. A line whose words changed
 * meanwhile is left alone; the answer says whether the line was found.
 */
export async function changeNoteLine(app: App, file: TFile, key: string, change: (line: string) => string): Promise<boolean> {
  let found = false;
  const seen = (index: number | undefined) => (found = index !== undefined);
  await changeFile(app, file, {
    inEditor: (editor) => changeLineInEditor(editor, key, change, seen),
    inText: (text) => changeLineInText(text, key, change, seen),
  });
  return found;
}

type Seen = (index: number | undefined) => void;

function changeLineInText(text: string, key: string, change: (line: string) => string, seen: Seen = () => undefined): string {
  const index = lineOfNote(text, key);
  seen(index);
  if (index === undefined) return text;
  const lines = text.split('\n');
  lines[index] = change(lines[index] ?? '');
  return lines.join('\n');
}

function changeLineInEditor(editor: Editor, key: string, change: (line: string) => string, seen: Seen = () => undefined): void {
  const index = lineOfNote(editor.getValue(), key);
  seen(index);
  if (index === undefined) return;
  const old = editor.getLine(index);
  editor.replaceRange(change(old), { line: index, ch: 0 }, { line: index, ch: old.length });
}
