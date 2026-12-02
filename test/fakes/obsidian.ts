/**
 * A small stand-in for the `obsidian` package in tests: the classes the
 * plugin checks with `instanceof`, and an in-memory vault whose link index,
 * events and file writes behave like Obsidian's for the parts the plugin
 * uses. Not a full Obsidian: only what the topic-page sync touches.
 */

type Handler = (...args: unknown[]) => void;

export class TAbstractFile {
  constructor(
    public path: string,
    public parent: TFolder | null = null,
  ) {}

  get name(): string {
    return this.path.split('/').pop() ?? this.path;
  }
}

export class TFile extends TAbstractFile {
  stat = { ctime: Date.UTC(2026, 0, 1), mtime: 0, size: 0 };

  get basename(): string {
    return this.name.replace(/\.md$/, '');
  }

  get extension(): string {
    return this.name.split('.').pop() ?? '';
  }
}

export class TFolder extends TAbstractFile {
  children: TAbstractFile[] = [];
}

export class MarkdownView {
  mode: 'source' | 'preview' = 'source';

  constructor(
    public file: TFile,
    public editor: FakeEditor,
  ) {}

  getMode(): 'source' | 'preview' {
    return this.mode;
  }
}

/** An open editor on one file: what it holds is what the file holds, written through at once. */
export class FakeEditor {
  cursorLine = 0;

  constructor(
    private readonly vault: FakeVault,
    private readonly path: string,
  ) {}

  getValue(): string {
    return this.vault.contents.get(this.path) ?? '';
  }

  getLine(line: number): string {
    return this.getValue().split('\n')[line] ?? '';
  }

  getCursor(): { line: number; ch: number } {
    return { line: this.cursorLine, ch: 0 };
  }

  replaceRange(text: string, from: { line: number; ch: number }, to: { line: number; ch: number } = from): void {
    const lines = this.getValue().split('\n');
    const start = offsetOf(lines, from);
    const end = offsetOf(lines, to);
    const value = this.getValue();
    this.vault.edit(this.path, () => value.slice(0, start) + text + value.slice(end));
  }
}

function offsetOf(lines: string[], at: { line: number; ch: number }): number {
  return lines.slice(0, at.line).reduce((sum, line) => sum + line.length + 1, 0) + at.ch;
}

export class Vault {
  static recurseChildren(folder: TFolder, callback: (file: TAbstractFile) => void): void {
    for (const child of folder.children) {
      callback(child);
      if (child instanceof TFolder) Vault.recurseChildren(child, callback);
    }
  }
}

class Events {
  private readonly handlers = new Map<string, Handler[]>();

  on(name: string, handler: Handler): { name: string } {
    this.handlers.set(name, [...(this.handlers.get(name) ?? []), handler]);
    return { name };
  }

  trigger(name: string, ...args: unknown[]): void {
    (this.handlers.get(name) ?? []).forEach((handler) => handler(...args));
  }
}

const WIKILINK = /(?<!!)\[\[([^\]|#]+)/g;

/** The vault: files as text, folders made as needed, a link index rebuilt on every write. */
export class FakeVault extends Events {
  readonly contents = new Map<string, string>();
  private readonly files = new Map<string, TAbstractFile>();
  readonly root = new TFolder('');
  /** Counts writes per path, so a test can tell "nothing was written". */
  readonly writes = new Map<string, number>();

  constructor(private readonly metadataCache: FakeMetadataCache) {
    super();
    metadataCache.vault = this;
  }

  /** Puts a file in place without counting it as a change (the vault as it was on disk). */
  seed(path: string, text: string): TFile {
    const file = this.ensureFile(path);
    this.contents.set(path, text);
    return file;
  }

  getAbstractFileByPath(path: string): TAbstractFile | null {
    return path === '' ? this.root : (this.files.get(path) ?? null);
  }

  getMarkdownFiles(): TFile[] {
    return [...this.files.values()].filter((file): file is TFile => file instanceof TFile);
  }

  async cachedRead(file: TFile): Promise<string> {
    return this.contents.get(file.path) ?? '';
  }

  async read(file: TFile): Promise<string> {
    return this.cachedRead(file);
  }

  /** Paths open in an editor: Obsidian keeps their text in the editor, so a disk write would race it. */
  readonly openPaths = new Set<string>();

  async process(file: TFile, change: (text: string) => string): Promise<string> {
    if (this.openPaths.has(file.path)) throw new Error(`process() on ${file.path}, which is open in an editor`);
    const next = change(this.contents.get(file.path) ?? '');
    this.write(file, next);
    return next;
  }

  async modify(file: TFile, text: string): Promise<void> {
    this.write(file, text);
  }

  async create(path: string, text: string): Promise<TFile> {
    const file = this.ensureFile(path);
    this.write(file, text);
    return file;
  }

  async createFolder(path: string): Promise<void> {
    this.ensureFolder(path);
  }

  /** A change made by hand (the person typing, another app): written and announced like any change. */
  edit(path: string, change: (text: string) => string): void {
    const file = this.files.get(path) as TFile;
    this.write(file, change(this.contents.get(path) ?? ''));
  }

  delete(path: string): void {
    const file = this.files.get(path);
    if (!file) return;
    this.files.delete(path);
    this.contents.delete(path);
    file.parent?.children.splice(file.parent.children.indexOf(file), 1);
    this.metadataCache.reindex();
    this.trigger('delete', file);
  }

  private write(file: TFile, text: string): void {
    this.contents.set(file.path, text);
    this.writes.set(file.path, (this.writes.get(file.path) ?? 0) + 1);
    this.metadataCache.reindex();
    this.trigger('modify', file);
    this.metadataCache.trigger('resolve', file);
  }

  private ensureFile(path: string): TFile {
    const existing = this.files.get(path);
    if (existing instanceof TFile) return existing;
    const parent = this.ensureFolder(path.split('/').slice(0, -1).join('/'));
    const file = new TFile(path, parent);
    parent.children.push(file);
    this.files.set(path, file);
    return file;
  }

  private ensureFolder(path: string): TFolder {
    if (path === '') return this.root;
    const existing = this.files.get(path);
    if (existing instanceof TFolder) return existing;
    const parent = this.ensureFolder(path.split('/').slice(0, -1).join('/'));
    const folder = new TFolder(path, parent);
    parent.children.push(folder);
    this.files.set(path, folder);
    return folder;
  }
}

/** Resolves `[[name]]` by path or by file name, like Obsidian's shortest-path links. */
export class FakeMetadataCache extends Events {
  vault!: FakeVault;
  resolvedLinks: Record<string, Record<string, number>> = {};

  getFirstLinkpathDest(link: string): TFile | null {
    const files = this.vault.getMarkdownFiles();
    return files.find((file) => file.path === `${link}.md` || file.path === link) ?? files.find((file) => file.basename === link) ?? null;
  }

  getFileCache(): { frontmatter?: Record<string, unknown> } | null {
    return {};
  }

  reindex(): void {
    this.resolvedLinks = {};
    for (const file of this.vault.getMarkdownFiles()) {
      const counts: Record<string, number> = {};
      for (const match of (this.vault.contents.get(file.path) ?? '').matchAll(WIKILINK)) {
        const target = this.getFirstLinkpathDest((match[1] ?? '').trim());
        if (target) counts[target.path] = (counts[target.path] ?? 0) + 1;
      }
      this.resolvedLinks[file.path] = counts;
    }
  }
}

/** An app with no editors open: every write goes through the vault. */
export function fakeApp(): {
  vault: FakeVault;
  metadataCache: FakeMetadataCache;
  workspace: unknown;
  fileManager: unknown;
  openEditor: (path: string, mode?: 'source' | 'preview') => FakeEditor;
} {
  const metadataCache = new FakeMetadataCache();
  const vault = new FakeVault(metadataCache);
  const views: MarkdownView[] = [];
  const openEditor = (path: string, mode: 'source' | 'preview' = 'source') => {
    // In reading view Obsidian follows the disk, so a disk write is safe there.
    if (mode === 'source') vault.openPaths.add(path);
    const editor = new FakeEditor(vault, path);
    const view = new MarkdownView(vault.getAbstractFileByPath(path) as TFile, editor);
    view.mode = mode;
    views.push(view);
    return editor;
  };
  return {
    vault,
    metadataCache,
    workspace: {
      getLeavesOfType: (type: string) => (type === 'markdown' ? views.map((view) => ({ view })) : []), onLayoutReady: (callback: () => void) => callback(),
    },
    fileManager: { generateMarkdownLink: (file: TFile) => `[[${file.basename}]]` },
    openEditor,
  };
}

/** A plugin that only collects its event registrations. */
export function fakePlugin(): { registerEvent: (ref: unknown) => void } {
  return { registerEvent: () => undefined };
}
