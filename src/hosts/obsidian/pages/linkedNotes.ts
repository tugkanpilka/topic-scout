import type { App, Editor } from 'obsidian';
import { MarkdownView, TFile } from 'obsidian';

import { fingerprint } from '../../../core/fingerprint';
import { blockIdFor, blockIdOf, unusedBlockId } from '../workspace/blockIds';
import { plainText, readBlocks, toNotes } from '../workspace/paragraphs';
import { partsOf } from '../workspace/sourceLine';
import type { NoteRef } from './notesSection';
import { dayFromName } from './notesSection';

/** A linked paragraph found in a file, before its block id is sure. */
interface Found {
  line: number;
  /** The last line of its markdown block: where the block id is. */
  end: number;
  blockId: string;
  missing: boolean;
  text: string;
  words: string;
  /** The note's id within its file: its fingerprint, `#2` for a second copy. */
  id: string;
}

/**
 * Every paragraph outside the topic folder that links to `topicPath`, as
 * embeddable references. A paragraph without a block id gets one, written at
 * the end of its line: an embed needs it.
 */
export class LinkedNotes {
  constructor(
    private readonly app: App,
    private readonly isTopicPage: (path: string) => boolean,
  ) {}

  async of(topicPath: string): Promise<NoteRef[]> {
    const notes: NoteRef[] = [];
    for (const source of this.sourcesLinking(topicPath)) notes.push(...(await this.inFile(source, topicPath)));
    return notes;
  }

  /** Files that link to the topic, from Obsidian's resolved-link index. */
  private sourcesLinking(topicPath: string): TFile[] {
    const resolved = this.app.metadataCache.resolvedLinks;
    const paths = Object.keys(resolved).filter((path) => resolved[path]?.[topicPath] && !this.isTopicPage(path));
    return paths.map((path) => this.app.vault.getAbstractFileByPath(path)).filter((file): file is TFile => file instanceof TFile);
  }

  private async inFile(file: TFile, topicPath: string): Promise<NoteRef[]> {
    const found = this.linkedLines(await this.textOf(file), file.path, topicPath);
    await this.addMissingIds(file, found.filter((entry) => entry.missing));
    const day = dayFromName(file.basename) ?? new Date(file.stat.ctime);
    const linkPath = file.path.replace(/\.md$/, '');
    return found.map((entry) => ({ linkPath, blockId: entry.blockId, day, line: entry.line, text: entry.text, words: entry.words, textKey: entry.id }));
  }

  /** The lines whose links lead to the topic, with their block id or a new one. */
  private linkedLines(text: string, sourcePath: string, topicPath: string): Found[] {
    const lines = text.split('\n');
    const leadsThere = (link: string) => this.app.metadataCache.getFirstLinkpathDest(link, sourcePath)?.path === topicPath;
    const blocks = readBlocks(text);
    const idAt = new Map(toNotes(blocks, () => undefined).map((placed) => [placed.line, placed.note.id]));
    const newIds = new BlockIds(lines, idAt);
    return blocks
      .filter((block) => block.links.some(leadsThere) && idAt.has(block.line))
      .map((block) => {
        const existing = blockIdOf(lines[block.end] ?? '');
        const words = partsOf(lines[block.line] ?? '').words;
        const blockId = existing ?? newIds.forBlockEndingAt(block.end);
        return { line: block.line, end: block.end, blockId, missing: !existing, text: plainText(block.content), words, id: idAt.get(block.line) ?? '' };
      });
  }

  private async textOf(file: TFile): Promise<string> {
    const editor = this.editorOf(file.path);
    return editor ? editor.getValue() : this.app.vault.cachedRead(file);
  }

  /** Writes new block ids at the ends of their lines: in the open editor when there is one. */
  private async addMissingIds(file: TFile, missing: Found[]): Promise<void> {
    if (missing.length === 0) return;
    const editor = this.editorOf(file.path);
    const ends = onePerBlock(missing);
    if (editor) {
      // Never on the line being typed: the id would land under the caret. It comes with a later refresh.
      const typing = editor.getCursor().line;
      ends
        .filter((entry) => entry.end !== typing)
        .forEach((entry) => editor.replaceRange(` ^${entry.blockId}`, { line: entry.end, ch: editor.getLine(entry.end).trimEnd().length }));
      return;
    }
    await this.app.vault.process(file, (text) => withIds(text, ends));
  }

  private editorOf(path: string): Editor | undefined {
    const views = this.app.workspace.getLeavesOfType('markdown').map((leaf) => leaf.view);
    const view = views.find((candidate) => candidate instanceof MarkdownView && candidate.file?.path === path);
    return view instanceof MarkdownView ? view.editor : undefined;
  }
}

/**
 * New block ids for one file: one per block (lines of a paragraph share it),
 * never one the file already uses, never the same for two blocks.
 */
class BlockIds {
  private readonly used: Set<string>;
  private readonly byEnd = new Map<number, string>();

  constructor(
    private readonly lines: string[],
    private readonly noteIdAt: Map<number, string>,
  ) {
    this.used = new Set(lines.map(blockIdOf).filter((id): id is string => id !== undefined));
  }

  forBlockEndingAt(end: number): string {
    const known = this.byEnd.get(end);
    if (known) return known;
    const noteId = this.noteIdAt.get(end) ?? fingerprint(plainText(this.lines[end] ?? ''));
    const id = unusedBlockId(blockIdFor(noteId), this.used);
    this.used.add(id);
    this.byEnd.set(end, id);
    return id;
  }
}

/** The text with each missing block id appended to its line (lines that got one meanwhile are left alone). */
function withIds(text: string, missing: Found[]): string {
  const lines = text.split('\n');
  for (const entry of missing) {
    const line = lines[entry.end];
    if (line !== undefined && !blockIdOf(line)) lines[entry.end] = `${line.trimEnd()} ^${entry.blockId}`;
  }
  return lines.join('\n');
}

/** Lines of one paragraph share its block id: it is written once. */
function onePerBlock(missing: Found[]): Found[] {
  return missing.filter((entry, index) => missing.findIndex((other) => other.end === entry.end) === index);
}
