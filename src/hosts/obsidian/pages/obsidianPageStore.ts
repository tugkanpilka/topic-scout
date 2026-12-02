import type { App } from 'obsidian';
import { TFile } from 'obsidian';

import type { PageStore, Workspace } from '../../../app/ports';
import type { PageNote, PageSummary, PageView, Topic } from '../../../core/model';
import { changeNoteLine } from '../workspace/openFiles';
import { noteIdOf, partsOfNoteId, relinkLine } from '../../../core/page/relink';
import type { LinkedNotes } from './linkedNotes';
import type { NoteRef } from '../../../core/page/notesSection';
import { withMarkedPart } from '../../../core/page/notesSection';
import { summaryBody } from '../../../core/page/summarySection';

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
    await changeNoteLine(this.app, file, textKey, (line) => relinkLine(line, isOld, newLink));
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
