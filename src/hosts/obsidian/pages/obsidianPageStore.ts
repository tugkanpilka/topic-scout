import type { App, Editor } from 'obsidian';
import { MarkdownView, TFile } from 'obsidian';

import type { PageStore, Workspace } from '../../../app/ports';
import type { PageNote, PageSummary, PageView, Topic } from '../../../core/model';
import { lineOfNote } from '../workspace/paragraphs';
import { noteIdOf, partsOfNoteId, relinkLine } from '../workspace/relink';
import type { LinkedNotes } from './linkedNotes';
import type { NoteRef } from './notesSection';
import { withMarkedPart } from './notesSection';
import { summaryBody } from './summarySection';

/**
 * `PageStore` in an Obsidian vault. A page note's id is its note's path and
 * block id (`2026-12-01#^ts-a1b2`), which is also an Obsidian link to it.
 * Topics come from the same `Workspace` the suggestions use.
 */
export class ObsidianPageStore implements PageStore {
  constructor(
    private readonly app: App,
    private readonly topics: Pick<Workspace, 'listTopics' | 'createTopic'>,
    private readonly linkedNotes: LinkedNotes,
  ) {}

  /** The page, its sections and theirs (two levels), and every note linked to any of them. */
  async readPage(topicId: string): Promise<PageView> {
    const all = await this.topics.listTopics();
    const topic = all.find((candidate) => candidate.id === topicId) ?? { id: topicId, name: topicId, description: '', formerNames: [] };
    const sections = sectionsOf(all, topicId);
    const notes = await this.notesOf([topic, ...sections], topicId);
    return { topic, sections, notes };
  }

  createTopic(topic: { name: string; description: string }, parentId?: string): Promise<string> {
    return this.topics.createTopic(topic, parentId);
  }

  async relink(noteId: string, fromTopicId: string, toTopicId: string): Promise<void> {
    const { path, textKey } = partsOfNoteId(noteId);
    const file = this.fileAt(path);
    const newLink = this.app.fileManager.generateMarkdownLink(this.fileAt(toTopicId), path);
    const isOld = (target: string) => this.app.metadataCache.getFirstLinkpathDest(target, path)?.path === fromTopicId;
    const change = (line: string) => relinkLine(line, isOld, newLink);
    const editor = this.editorOf(path);
    if (editor) changeLineInEditor(editor, textKey, change);
    else await this.app.vault.process(file, (text) => changeLineInText(text, textKey, change));
  }

  async writeSummary(topicId: string, summary: PageSummary): Promise<void> {
    const body = summaryBody(summary);
    await this.app.vault.process(this.fileAt(topicId), (page) => withMarkedPart(page, 'summary', body));
  }

  /** Oldest first, as the editor and the summary read a page. */
  private async notesOf(entries: Topic[], pageId: string): Promise<PageNote[]> {
    const notes: PageNote[] = [];
    for (const entry of entries) {
      const refs = await this.linkedNotes.of(entry.id);
      notes.push(...refs.sort(oldestFirst).map((ref) => pageNoteOf(ref, entry.id === pageId ? undefined : entry.id)));
    }
    return notes;
  }

  private fileAt(path: string): TFile {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) throw new Error(`No file at ${path}`);
    return file;
  }

  private editorOf(path: string): Editor | undefined {
    const views = this.app.workspace.getLeavesOfType('markdown').map((leaf) => leaf.view);
    const view = views.find((candidate) => candidate instanceof MarkdownView && candidate.file?.path === path);
    return view instanceof MarkdownView ? view.editor : undefined;
  }
}

/** The page's sections and their sections, parents before children. */
function sectionsOf(all: Topic[], pageId: string): Topic[] {
  const children = (parentId: string) => all.filter((topic) => topic.parentId === parentId);
  return children(pageId).flatMap((section) => [section, ...children(section.id)]);
}

function oldestFirst(a: NoteRef, b: NoteRef): number {
  return a.day.getTime() - b.day.getTime() || a.line - b.line;
}

function pageNoteOf(ref: NoteRef, sectionId: string | undefined): PageNote {
  const day = `${ref.day.getFullYear()}-${String(ref.day.getMonth() + 1).padStart(2, '0')}-${String(ref.day.getDate()).padStart(2, '0')}`;
  return { id: noteIdOf(ref.linkPath, ref.blockId, ref.textKey), day, text: ref.text, sectionId };
}

/** The note's line found by its key (the fingerprint of its words): a note whose words changed is left alone. */
function changeLineInText(text: string, textKey: string, change: (line: string) => string): string {
  const index = lineOfNote(text, textKey);
  if (index === undefined) return text;
  const lines = text.split('\n');
  lines[index] = change(lines[index] ?? '');
  return lines.join('\n');
}

function changeLineInEditor(editor: Editor, textKey: string, change: (line: string) => string): void {
  const index = lineOfNote(editor.getValue(), textKey);
  if (index === undefined) return;
  const old = editor.getLine(index);
  editor.replaceRange(change(old), { line: index, ch: 0 }, { line: index, ch: old.length });
}
