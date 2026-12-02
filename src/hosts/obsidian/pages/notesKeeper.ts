import type { App, Plugin, TAbstractFile } from 'obsidian';
import { TFile, TFolder, Vault } from 'obsidian';

import type { LinkedNotes } from './linkedNotes';
import type { PageWrites } from './pageWrites';
import type { NoteGroup } from '../../../core/page/notesSection';
import { notesBody, withNotesSection } from '../../../core/page/notesSection';

/** How long after the last change a topic page is brought up to date. */
export const REFRESH_DELAY_MS = 2000;

export interface NotesKeeperParts {
  app: App;
  linkedNotes: LinkedNotes;
  isTopicPage: (path: string) => boolean;
  topicFolder: () => string;
  /** Read on every change, so the setting counts at once. */
  enabled: () => boolean;
  heading: string;
  formatDay: (day: Date) => string;
  writes: PageWrites;
}

/** A page the person changed this recently is left alone for now; its refresh waits. */
export const PERSON_QUIET_MS = 4000;

/**
 * Keeps the "Notes" part of each topic page up to date. It listens to
 * Obsidian's link index: when a note that links to topic pages (or used to)
 * changes, those pages (and the pages they are sections of) are refreshed a
 * moment later. A page is written only when its part really changed.
 */
export class NotesKeeper {
  /** Per note: how many links it holds to each topic page. */
  private readonly counts = new Map<string, Record<string, number>>();
  private readonly due = new Set<string>();
  private timer: number | undefined;

  constructor(private readonly parts: NotesKeeperParts) {}

  /** Starts listening. The first fill (`refreshAll`) is the caller's: edits made meanwhile are carried back first. */
  start(plugin: Plugin): void {
    const { metadataCache, vault } = this.parts.app;
    plugin.registerEvent(metadataCache.on('resolve', (file) => this.noteChanged(file)));
    plugin.registerEvent(vault.on('delete', (file) => this.noteDeleted(file)));
  }

  /** Every topic page, as a list: only the topic folder is walked. */
  topicPages(): TFile[] {
    return pagesIn(this.parts.app, this.parts.topicFolder(), true);
  }

  /** Every topic page, now (also the "rebuild" path after the setting is turned on). */
  refreshAll(): void {
    this.rememberAllCounts();
    this.topicPages().forEach((file) => this.schedule(file.path));
  }

  private rememberAllCounts(): void {
    for (const [path, targets] of Object.entries(this.parts.app.metadataCache.resolvedLinks)) this.counts.set(path, this.topicCounts(targets));
  }

  private noteChanged(file: TFile): void {
    if (this.parts.isTopicPage(file.path)) return;
    const before = this.counts.get(file.path) ?? {};
    const now = this.topicCounts(this.parts.app.metadataCache.resolvedLinks[file.path] ?? {});
    this.counts.set(file.path, now);
    // Every topic the note links, before or now: the pages quote its words, which may have changed too.
    new Set([...Object.keys(before), ...Object.keys(now)]).forEach((topic) => this.schedule(topic));
  }

  private noteDeleted(file: TAbstractFile): void {
    Object.keys(this.counts.get(file.path) ?? {}).forEach((topic) => this.schedule(topic));
    this.counts.delete(file.path);
  }

  private topicCounts(targets: Record<string, number>): Record<string, number> {
    return Object.fromEntries(Object.entries(targets).filter(([path]) => this.parts.isTopicPage(path)));
  }

  /** Refreshes the page and the page it is a section of, once the changes settle. */
  schedule(topicPath: string): void {
    if (!this.parts.enabled()) return;
    this.due.add(topicPath);
    const parent = parentPagePath(topicPath);
    if (parent && this.parts.isTopicPage(parent)) this.due.add(parent);
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), REFRESH_DELAY_MS);
  }

  private async flush(): Promise<void> {
    const pages = [...this.due];
    this.due.clear();
    for (const page of pages) await this.refresh(page);
  }

  /** Writes the page's "Notes" part when it differs from what is there. */
  private async refresh(topicPath: string): Promise<void> {
    const page = this.parts.app.vault.getAbstractFileByPath(topicPath);
    if (!(page instanceof TFile) || this.waitForPerson(topicPath)) return;
    const body = notesBody(await this.groupsOf(page), this.parts.formatDay);
    const current = await this.parts.app.vault.cachedRead(page);
    const next = withNotesSection(current, body, this.parts.heading);
    if (next === current) return;
    await this.parts.app.vault.process(page, (text) => this.ownWrite(page.path, withNotesSection(text, body, this.parts.heading)));
  }

  /** True (and the refresh rescheduled) while the person is still changing the page. */
  private waitForPerson(topicPath: string): boolean {
    if (!this.parts.writes.editedWithin(topicPath, PERSON_QUIET_MS)) return false;
    this.schedule(topicPath);
    return true;
  }

  /** Notes what the plugin is writing, so the write is not taken for the person's edit. */
  private ownWrite(path: string, content: string): string {
    this.parts.writes.markOwn(path, content);
    return content;
  }

  /** The page's own notes, then one group per section page (`Topics/Ayşe/Fiyat.md`). */
  private async groupsOf(page: TFile): Promise<NoteGroup[]> {
    const own: NoteGroup = { notes: await this.parts.linkedNotes.of(page.path) };
    const sections = pagesIn(this.parts.app, page.path.replace(/\.md$/, ''), false);
    const sectionGroups = await Promise.all(
      sections.map(async (section) => ({ heading: section.basename, notes: await this.parts.linkedNotes.of(section.path) })),
    );
    return [own, ...sectionGroups];
  }
}

/** `Topics/Ayşe/Fiyat.md` is a section of `Topics/Ayşe.md`. */
export function parentPagePath(topicPath: string): string | undefined {
  const slash = topicPath.lastIndexOf('/');
  return slash > 0 ? `${topicPath.slice(0, slash)}.md` : undefined;
}

/**
 * The markdown pages in a folder: all of them (`deep`), or only those directly
 * in it, which are a page's sections (`Topics/Ayşe/*.md` for `Topics/Ayşe.md`).
 * Only that folder is walked, never the rest of the vault.
 */
function pagesIn(app: App, folderPath: string, deep: boolean): TFile[] {
  const folder = app.vault.getAbstractFileByPath(folderPath);
  if (!(folder instanceof TFolder)) return [];
  const pages: TFile[] = [];
  const keep = (child: TAbstractFile) => {
    if (child instanceof TFile && child.extension === 'md') pages.push(child);
  };
  if (deep) Vault.recurseChildren(folder, keep);
  else folder.children.forEach(keep);
  return pages;
}
