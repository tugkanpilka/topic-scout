import type { App, Editor, Plugin, TAbstractFile } from 'obsidian';
import { MarkdownView, TFile } from 'obsidian';

import { fingerprint } from '../../../core/fingerprint';
import { lineOfNote, plainText } from '../workspace/paragraphs';
import { withWords } from '../workspace/sourceLine';
import { markedPart } from './notesSection';
import type { PageWrites } from './pageWrites';
import type { QuotedLine } from './quotedLine';
import { editedQuotes, sourcePathOf } from './quotedLine';

/** How long after the last change to a topic page its edits are carried back. */
export const SYNC_DELAY_MS = 1500;

export interface BackSyncParts {
  app: App;
  isTopicPage: (path: string) => boolean;
  /** Every topic page, for the pass at start-up. */
  topicPages: () => TFile[];
  writes: PageWrites;
  /** Brings the page back in line with its notes once the person stops: a removed quote returns. */
  refreshLater: (path: string) => void;
}

/**
 * The other direction of the "Notes" part: when the person changes a quoted
 * line on a topic page, the line in the note it comes from takes the new
 * words (its marks, links and block id stay). If the source line changed too
 * in the meantime, the source wins and the page is rewritten from it.
 */
export class BackSync {
  private readonly timers = new Map<string, number>();

  constructor(private readonly parts: BackSyncParts) {}

  start(plugin: Plugin): void {
    plugin.registerEvent(this.parts.app.vault.on('modify', (file) => this.pageChanged(file)));
  }

  /**
   * Carries back edits made while the plugin was not running (Obsidian closed,
   * another app): run before the first refresh, which would otherwise write
   * over them.
   */
  async syncAll(): Promise<void> {
    for (const page of this.parts.topicPages()) await this.carryBackAll(await this.parts.app.vault.cachedRead(page));
  }

  private pageChanged(file: TAbstractFile): void {
    if (!(file instanceof TFile) || !this.parts.isTopicPage(file.path)) return;
    window.clearTimeout(this.timers.get(file.path));
    this.timers.set(file.path, window.setTimeout(() => void this.sync(file), SYNC_DELAY_MS));
  }

  private async sync(page: TFile): Promise<void> {
    const content = await this.parts.app.vault.cachedRead(page);
    if (this.parts.writes.isOwn(page.path, content)) return;
    this.parts.writes.personEdited(page.path);
    await this.carryBackAll(content);
    this.parts.refreshLater(page.path);
  }

  private async carryBackAll(page: string): Promise<void> {
    const fingerprintOfWords = (words: string) => fingerprint(plainText(words));
    for (const quote of editedQuotes(markedPart(page, 'notes'), fingerprintOfWords)) await this.carryBack(quote);
  }

  /** Writes the new words into the source line, found by the key the quote was written with. */
  private async carryBack(quote: QuotedLine): Promise<void> {
    const source = this.parts.app.vault.getAbstractFileByPath(sourcePathOf(quote.target));
    if (!(source instanceof TFile)) return;
    const change = (line: string) => withWords(line, quote.words);
    const editor = this.editorOf(source.path);
    if (editor) changeInEditor(editor, quote.key, change);
    else await this.parts.app.vault.process(source, (text) => changeInText(text, quote.key, change));
  }

  private editorOf(path: string): Editor | undefined {
    const views = this.parts.app.workspace.getLeavesOfType('markdown').map((leaf) => leaf.view);
    const view = views.find((candidate) => candidate instanceof MarkdownView && candidate.file?.path === path);
    return view instanceof MarkdownView ? view.editor : undefined;
  }
}

/** The source's line by its key; a line whose words changed meanwhile is left alone (the source wins). */
function changeInText(text: string, key: string, change: (line: string) => string): string {
  const index = lineOfNote(text, key);
  if (index === undefined) return text;
  const lines = text.split('\n');
  lines[index] = change(lines[index] ?? '');
  return lines.join('\n');
}

function changeInEditor(editor: Editor, key: string, change: (line: string) => string): void {
  const index = lineOfNote(editor.getValue(), key);
  if (index === undefined) return;
  const old = editor.getLine(index);
  editor.replaceRange(change(old), { line: index, ch: 0 }, { line: index, ch: old.length });
}
