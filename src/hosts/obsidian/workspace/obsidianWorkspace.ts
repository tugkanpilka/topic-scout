import type { App, Editor } from 'obsidian';
import { MarkdownView, TFile, TFolder, Vault } from 'obsidian';

import { WorkspaceError } from '../../../app/errors';
import type { Workspace } from '../../../app/ports';
import type { Note, Topic } from '../../../core/model';

import { blockIdFor, linkEdits } from './blockIds';
import { placeOfNote, readBlocks, toNotes, withLinkAppended } from './paragraphs';
import { isTopicPath, topicFileContent, topicPath, topicsFrom } from './topicFiles';
import type { TopicFile } from './topicFiles';

/**
 * `Workspace` in an Obsidian vault. A document's id is its path. The text
 * comes from the open editor when the file is open (fresher than the disk),
 * else from the vault. Links are written with Obsidian's own
 * `fileManager.generateMarkdownLink`, so they follow the person's link
 * settings and never point at a same-named file elsewhere; into the open
 * editor when there is one, else with `vault.process`.
 * Everything with logic is in `paragraphs.ts` and `topicFiles.ts`.
 */
export class ObsidianWorkspace implements Workspace {
  constructor(
    private readonly app: App,
    private readonly topicFolder: () => string,
  ) {}

  async readNotes(documentId: string): Promise<Note[]> {
    const text = await this.currentText(documentId);
    const placed = toNotes(readBlocks(text), (link) => this.topicOf(link, documentId));
    return placed.map((entry) => entry.note);
  }

  /** Only the topic folder is walked: the rest of the vault is never listed. */
  async listTopics(): Promise<Topic[]> {
    const folder = this.app.vault.getAbstractFileByPath(this.topicFolder());
    if (!(folder instanceof TFolder)) return [];
    const files: TopicFile[] = [];
    Vault.recurseChildren(folder, (child) => {
      if (child instanceof TFile && child.extension === 'md') files.push(this.topicFileOf(child));
    });
    return topicsFrom(files, this.topicFolder());
  }

  private topicFileOf(file: TFile): TopicFile {
    return { path: file.path, basename: file.basename, frontmatter: this.app.metadataCache.getFileCache(file)?.frontmatter };
  }

  /** A page already at that path is reused, so a second "Link to" never makes a copy. */
  async createTopic(topic: { name: string; description: string }, parentId?: string): Promise<string> {
    const path = topicPath(this.topicFolder(), topic.name, parentId);
    if (this.app.vault.getAbstractFileByPath(path)) return path;
    await this.createFolders(path);
    await this.app.vault.create(path, topicFileContent(topic.description));
    return path;
  }

  async link(documentId: string, noteId: string, topicId: string): Promise<void> {
    const linkText = this.app.fileManager.generateMarkdownLink(this.fileAt(topicId), documentId);
    const editor = this.openEditor(documentId);
    if (editor) {
      appendInEditor(editor, noteId, linkText);
      return;
    }
    await this.app.vault.process(this.fileAt(documentId), (text) => withLinkAppended(text, noteId, linkText));
  }

  /** Host only: the ids of the notes on these lines (0-based) of the document. */
  async noteIdsAt(documentId: string, lines: number[]): Promise<string[]> {
    const wanted = new Set(lines);
    const placed = toNotes(readBlocks(await this.currentText(documentId)), () => undefined);
    return placed.filter((entry) => wanted.has(entry.line)).map((entry) => entry.note.id);
  }

  /** Host only: whether the document is a topic page (those are never analysed in v1). */
  isTopicPage(documentId: string): boolean {
    return isTopicPath(documentId, this.topicFolder());
  }

  /** The open editor's text when the file is open (it may not be saved yet), else the vault's. */
  private async currentText(path: string): Promise<string> {
    const editor = this.openEditor(path);
    return editor ? editor.getValue() : this.app.vault.cachedRead(this.fileAt(path));
  }

  private openEditor(path: string): Editor | undefined {
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view;
      if (view instanceof MarkdownView && view.file?.path === path) return view.editor;
    }
    return undefined;
  }

  private fileAt(path: string): TFile {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) return file;
    throw new WorkspaceError('notFound', `${path} is not in the vault.`);
  }

  /** A link is a topic only when Obsidian resolves it to a page in the topic folder. */
  private topicOf(link: string, sourcePath: string): string | undefined {
    const target = this.app.metadataCache.getFirstLinkpathDest(link, sourcePath);
    return target && isTopicPath(target.path, this.topicFolder()) ? target.path : undefined;
  }

  /** Each missing folder on the way, top first: `vault.create` does not make them. */
  private async createFolders(path: string): Promise<void> {
    const parts = path.split('/').slice(0, -1);
    for (let depth = 1; depth <= parts.length; depth++) {
      const folder = parts.slice(0, depth).join('/');
      if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
    }
  }
}

/** Into the open editor, so the person's cursor and undo history stay where they were. */
function appendInEditor(editor: Editor, noteId: string, linkText: string): void {
  const place = placeOfNote(editor.getValue(), noteId);
  if (!place) throw new WorkspaceError('stale', `The note ${noteId} is no longer there.`);
  const lines = editor.getValue().split('\n');
  // Each edit is an insertion, latest first, so the caret on those lines stays put.
  for (const edit of linkEdits(lines, place, linkText, blockIdFor(noteId))) {
    editor.replaceRange(edit.text, { line: edit.line, ch: edit.at });
  }
}
