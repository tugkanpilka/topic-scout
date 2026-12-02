/**
 * The topic page's "Notes" part, both ways, on an in-memory vault that
 * behaves like Obsidian's for the parts the plugin uses (test/fakes/obsidian).
 * Each test is one thing a person does; the assertions read the files.
 */
import type { App, Plugin } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BackSync } from '../../../src/hosts/obsidian/pages/backSync';
import { LinkedNotes } from '../../../src/hosts/obsidian/pages/linkedNotes';
import { NotesKeeper } from '../../../src/hosts/obsidian/pages/notesKeeper';
import { PageWrites } from '../../../src/hosts/obsidian/pages/pageWrites';
import { fakeApp, fakePlugin } from '../../fakes/obsidian';

const PAGE = 'Topics/Ayşe.md';
const NOTE = '2026-11-25.md';
const FRONT = '---\ndescription: Customer\naliases: []\n---\n';

type World = ReturnType<typeof fakeApp> & { keeper: NotesKeeper; backSync: BackSync; notCarried: string[] };

interface Options {
  extra?: Record<string, string>;
  enabled?: boolean;
}

function world(note: string, page = FRONT, options: Options = {}): World {
  const app = fakeApp();
  app.vault.seed(PAGE, page);
  app.vault.seed(NOTE, note);
  Object.entries(options.extra ?? {}).forEach(([path, content]) => app.vault.seed(path, content));
  app.metadataCache.reindex();
  const writes = new PageWrites();
  const isTopicPage = (path: string) => path.startsWith('Topics/');
  const keeper = new NotesKeeper({
    app: app as unknown as App,
    linkedNotes: new LinkedNotes(app as unknown as App, isTopicPage),
    isTopicPage,
    topicFolder: () => 'Topics',
    enabled: () => options.enabled ?? true,
    heading: 'Notes',
    formatDay: (day) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`,
    writes,
  });
  const notCarried: string[] = [];
  const backSync = new BackSync({
    app: app as unknown as App,
    isTopicPage,
    topicPages: () => keeper.topicPages(),
    writes,
    refreshLater: (path) => keeper.schedule(path),
    notCarried: (words) => notCarried.push(words),
  });
  keeper.start(fakePlugin() as unknown as Plugin);
  backSync.start(fakePlugin() as unknown as Plugin);
  return Object.assign(app, { keeper, backSync, notCarried });
}

/** Lets every pending refresh and sync run, as minutes passing would. */
async function settle(): Promise<void> {
  for (let round = 0; round < 6; round++) await vi.advanceTimersByTimeAsync(5000);
}

async function started(note: string, page?: string, options?: Options): Promise<World> {
  const w = world(note, page, options);
  await w.backSync.syncAll();
  w.keeper.refreshAll();
  await settle();
  return w;
}

const text = (w: World, path: string) => w.vault.contents.get(path) ?? '';
const quotes = (w: World) => text(w, PAGE).split('\n').filter((line) => line.includes('%%'));

/** The person changes a quote's words on the topic page, the way typing there would. */
function editQuote(w: World, from: string, to: string): void {
  w.vault.edit(PAGE, (page) => page.replace(from, to));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-02T10:00:00Z'));
  vi.stubGlobal('window', globalThis);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('notes to the topic page', () => {
  it('quotes every linked line with its day and key, and gives the paragraph a block id', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n\nBaşka bir şey.\n');

    expect(text(w, NOTE)).toMatch(/^Ayşe indirim istedi\. \[\[Ayşe\]\] \^ts-[0-9a-f]{8}\n/);
    expect(quotes(w)).toHaveLength(1);
    expect(quotes(w)[0]).toMatch(/^- Ayşe indirim istedi\. \[\[2026-11-25#\^ts-[0-9a-f]{8}\|2026-11-25\]\] %%[0-9a-f]{14}%%$/);
  });

  it('follows an edit of the source line', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n');

    w.vault.edit(NOTE, (note) => note.replace('istedi', 'istedi, yarın cevaplarım'));
    await settle();

    expect(quotes(w)[0]).toContain('- Ayşe indirim istedi, yarın cevaplarım. [[');
  });

  it('drops a quote when its link or its note is gone', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n\nAyşe arayacak. [[Ayşe]]\n');

    w.vault.edit(NOTE, (note) => note.replace('arayacak. [[Ayşe]]', 'arayacak.'));
    await settle();
    expect(quotes(w)).toHaveLength(1);

    w.vault.delete(NOTE);
    await settle();
    expect(quotes(w)).toHaveLength(0);
  });
});

describe('the topic page to notes', () => {
  it('writes an edited quote into its source line, keeping marks, links and block id', async () => {
    const w = await started('- [ ] Ayşe indirim istedi. [[Ayşe]]\n');
    const id = /\^(ts-[0-9a-f]+)/.exec(text(w, NOTE))?.[1];

    editQuote(w, 'Ayşe indirim istedi.', 'Ayşe yüzde 15 indirim istedi.');
    await settle();

    expect(text(w, NOTE)).toBe(`- [ ] Ayşe yüzde 15 indirim istedi. [[Ayşe]] ^${id}\n`);
    expect(quotes(w)[0]).toContain('- Ayşe yüzde 15 indirim istedi. [[');
  });

  it('stops after one round: no write follows the page refresh', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n');
    editQuote(w, 'indirim', 'büyük indirim');
    await settle();
    const counts = [w.vault.writes.get(NOTE), w.vault.writes.get(PAGE)];

    await settle();
    await settle();

    expect([w.vault.writes.get(NOTE), w.vault.writes.get(PAGE)]).toEqual(counts);
  });

  it('lets the source win when both changed: the page edit is not written over it', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n');

    w.vault.edit(NOTE, (note) => note.replace('istedi', 'istemedi'));
    editQuote(w, 'Ayşe indirim istedi.', 'Ayşe büyük indirim istedi.');
    await settle();

    expect(text(w, NOTE)).toContain('Ayşe indirim istemedi.');
    expect(text(w, NOTE)).not.toContain('büyük');
    expect(quotes(w)[0]).toContain('- Ayşe indirim istemedi. [[');
  });

  it('changes only the line whose quote was edited in a paragraph of several lines', async () => {
    const w = await started('Ayşe ile konuştuk. [[Ayşe]]\nAnlaştık. [[Ayşe]]\nPilot ocakta.\n');

    editQuote(w, '- Anlaştık. [[', '- Anlaştık, fiyat sabit. [[');
    await settle();

    const lines = text(w, NOTE).split('\n');
    expect(lines[0]).toBe('Ayşe ile konuştuk. [[Ayşe]]');
    expect(lines[1]).toBe('Anlaştık, fiyat sabit. [[Ayşe]]');
    expect(lines[2]).toMatch(/^Pilot ocakta\. \^ts-[0-9a-f]+$/);
  });

  it('changes the second of two identical lines when its quote is the one edited', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n\nAyşe aradı. [[Ayşe]]\n');
    const second = quotes(w).find((line) => /%%[0-9a-f]+#2%%/.test(line)) ?? '';

    editQuote(w, second, second.replace('Ayşe aradı.', 'Ayşe yine aradı.'));
    await settle();

    const lines = text(w, NOTE).split('\n');
    expect(lines[0]).toMatch(/^Ayşe aradı\. \[\[Ayşe\]\]/);
    expect(lines[2]).toMatch(/^Ayşe yine aradı\. \[\[Ayşe\]\]/);
  });

  it('takes its id off a line written right above another, so it never shows as text', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n');
    const firstId = /\^(ts-[\w-]+)/.exec(text(w, NOTE))?.[1] ?? '';
    w.vault.edit(NOTE, (note) => `${note.trimEnd()}\nYine aradı. [[Ayşe]]\n`);
    await settle();

    const lines = text(w, NOTE).split('\n');
    expect(lines[0]).toBe('Ayşe aradı. [[Ayşe]]');
    const lastId = /\^(ts-[\w-]+)$/.exec(lines[1] ?? '')?.[1] ?? '';
    expect(lastId).not.toBe('');
    expect(lastId).not.toBe(firstId);
    expect(quotes(w).every((line) => line.includes(`#^${lastId}|`))).toBe(true);
  });

  it('gives two identical lines different block ids, so each quote opens its own line', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n\nAyşe aradı. [[Ayşe]]\n');
    const ids = text(w, NOTE).split('\n').map((line) => /\^(ts-[\w-]+)$/.exec(line)?.[1]).filter(Boolean);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    const targets = quotes(w).map((line) => /#\^(ts-[\w-]+)\|/.exec(line)?.[1]);
    expect(new Set(targets)).toEqual(new Set(ids));
  });

  it('keeps carrying a quote the person goes on changing before the page refreshes', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n');
    editQuote(w, 'Ayşe indirim istedi.', 'Ayşe yüzde 10 indirim istedi.');
    await vi.advanceTimersByTimeAsync(2000);
    editQuote(w, 'yüzde 10 indirim', 'yüzde 15 indirim');
    await settle();

    expect(text(w, NOTE)).toMatch(/^Ayşe yüzde 15 indirim istedi\. \[\[Ayşe\]\]/);
    expect(w.notCarried).toEqual([]);
  });

  it('tells the person when the note line changed at the same time, and keeps the note', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n');
    editQuote(w, 'Ayşe indirim istedi.', 'Ayşe sayfada değişti.');
    w.vault.edit(NOTE, (note) => note.replace('Ayşe indirim istedi.', 'Ayşe notta değişti.'));
    await settle();

    expect(text(w, NOTE)).toMatch(/^Ayşe notta değişti\./);
    expect(w.notCarried).toEqual(['Ayşe sayfada değişti.']);
    expect(quotes(w)[0]).toMatch(/^- Ayşe notta değişti\./);
  });

  it('never deletes in the source: a removed or emptied quote just comes back', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n');
    const source = text(w, NOTE);
    const quote = quotes(w)[0] ?? '';

    editQuote(w, `${quote}\n`, '');
    await settle();
    expect(text(w, NOTE)).toBe(source);
    expect(quotes(w)).toHaveLength(1);

    editQuote(w, '- Ayşe indirim istedi. [[', '-  [[');
    await settle();
    expect(text(w, NOTE)).toBe(source);
  });

  it('keeps a line the person adds inside the part, below it', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n');
    const quote = quotes(w)[0] ?? '';

    editQuote(w, quote, `${quote}\nBenim notum`);
    w.vault.edit(NOTE, (note) => note.replace('istedi', 'istedi!'));
    await settle();

    expect(text(w, PAGE)).toMatch(/<!-- \/topic-scout:notes -->\nBenim notum\n/);
    expect(text(w, PAGE).match(/Benim notum/g)).toHaveLength(1);
  });

  it('does not rewrite the page while the person is still editing it', async () => {
    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n');
    const pageWrites = w.vault.writes.get(PAGE) ?? 0;

    w.vault.edit(PAGE, (page) => `${page}\nYazıyorum`);
    await vi.advanceTimersByTimeAsync(1600);
    w.vault.edit(NOTE, (note) => note.replace('istedi', 'istedi!'));
    await vi.advanceTimersByTimeAsync(2500);

    expect(w.vault.writes.get(PAGE)).toBe(pageWrites + 1);
    await settle();
    expect(quotes(w)[0]).toContain('istedi!.');
  });
});

describe('while Obsidian was closed', () => {
  it('carries a page edit made meanwhile back to the note before the first refresh', async () => {
    const before = await started('Ayşe indirim istedi. [[Ayşe]]\n');
    const page = text(before, PAGE).replace('Ayşe indirim istedi.', 'Ayşe çok indirim istedi.');

    const w = await started(text(before, NOTE), page);

    expect(text(w, NOTE)).toContain('Ayşe çok indirim istedi.');
    expect(quotes(w)[0]).toContain('- Ayşe çok indirim istedi. [[');
  });

  it('replaces a quote written by version 0.3.0 without writing it into the note', async () => {
    const legacy = `${FRONT}## Notes\n<!-- topic-scout:notes -->\n- Nov 25, 2026: Ayşe indirim istedi. [[2026-11-25#^ts-abc|↗]] %%161f8d83f5c226%%\n<!-- /topic-scout:notes -->\n`;

    const w = await started('Ayşe indirim istedi. [[Ayşe]]\n', legacy);

    expect(text(w, NOTE)).toMatch(/^Ayşe indirim istedi\. \[\[Ayşe\]\]/);
    expect(text(w, PAGE)).not.toContain('↗');
    expect(quotes(w)).toHaveLength(1);
  });
});

describe('more of a real vault', () => {
  it('shows a section page notes under its heading on the parent page, and refreshes the parent', async () => {
    const section = 'Topics/Ayşe/Fiyat.md';
    const w = await started('Ayşe aradı. [[Ayşe]]\n\nFiyat sabit. [[Fiyat]]\n', undefined, { extra: { [section]: FRONT } });

    expect(text(w, PAGE)).toMatch(/- Ayşe aradı\. \[\[[^\n]*\n\n### Fiyat\n- Fiyat sabit\. \[\[/);

    w.vault.edit(NOTE, (note) => note.replace('Fiyat sabit.', 'Fiyat yüzde 10 indirimli.'));
    await settle();
    expect(text(w, PAGE)).toContain('- Fiyat yüzde 10 indirimli. [[');
  });

  it('never quotes a topic page that links another topic, nor a note in a subfolder named like a page', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n', undefined, { extra: { 'Topics/Acme.md': `${FRONT}Ayşe orada çalışıyor. [[Ayşe]]\n` } });

    expect(quotes(w)).toHaveLength(1);
    expect(text(w, PAGE)).not.toContain('orada çalışıyor');
  });

  it('writes nothing at all when gathering notes is turned off', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n', undefined, { enabled: false });

    expect(text(w, PAGE)).toBe(FRONT);
    expect(w.vault.writes.get(PAGE)).toBeUndefined();
  });

  it('orders the page newest day first, then by note, then by line', async () => {
    const w = await started('B satırı. [[Ayşe]]\n\nA satırı. [[Ayşe]]\n', undefined, {
      extra: { '2026-11-20.md': 'Eski. [[Ayşe]]\n', 'Notes/Zeta.md': 'Zeta. [[Ayşe]]\n', 'Notes/Alfa.md': 'Alfa. [[Ayşe]]\n' },
    });

    const order = quotes(w).map((line) => /^- (\S+)/.exec(line)?.[1]);
    expect(order).toEqual(['B', 'A', 'Eski.', 'Alfa.', 'Zeta.']);
  });

  it('does not hold back a refresh after its own write: a note change shows within the usual delay', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n');

    w.vault.edit(NOTE, (note) => note.replace('aradı', 'yine aradı'));
    await vi.advanceTimersByTimeAsync(2500);

    expect(quotes(w)[0]).toContain('- Ayşe yine aradı. [[');
  });
});

describe('with the note open in an editor', () => {
  it('reads the editor, writes the block id there, but never on the line being typed', async () => {
    const w = world('Ayşe aradı. [[Ayşe]]\n\nŞimdi yazıyorum [[Ayşe]]\n');
    w.openEditor(NOTE).cursorLine = 2;
    w.keeper.refreshAll();
    await settle();

    const lines = text(w, NOTE).split('\n');
    expect(lines[0]).toMatch(/\^ts-[0-9a-f]+$/);
    expect(lines[2]).toBe('Şimdi yazıyorum [[Ayşe]]');
  });

  it("takes a stray id off in the editor, but not off the line being typed", async () => {
    const note = 'Ayşe aradı. [[Ayşe]] ^ts-old1\nYine aradı. [[Ayşe]] ^ts-old2\nSonra [[Ayşe]] ^ts-old3\nyazıyorum\n';
    const w = world(note);
    w.openEditor(NOTE).cursorLine = 2;
    w.keeper.refreshAll();
    await settle();

    const lines = text(w, NOTE).split('\n');
    expect(lines.slice(0, 3)).toEqual(['Ayşe aradı. [[Ayşe]]', 'Yine aradı. [[Ayşe]]', 'Sonra [[Ayşe]] ^ts-old3']);
    // The paragraph's last line takes the id.
    expect(lines[3]).toMatch(/^yazıyorum \^ts-[0-9a-f]+$/);
  });

  it('keeps a stray id that is not the plugin\'s own', async () => {
    const w = world('Ayşe aradı. [[Ayşe]] ^mine\nYine aradı. [[Ayşe]]\n');
    w.openEditor(NOTE).cursorLine = 5;
    w.keeper.refreshAll();
    await settle();

    expect(text(w, NOTE).split('\n')[0]).toBe('Ayşe aradı. [[Ayşe]] ^mine');
  });

  it('carries a page edit into the open editor', async () => {
    const w = world('- Ayşe aradı. [[Ayşe]]\n');
    w.openEditor(NOTE).cursorLine = 1;
    w.keeper.refreshAll();
    await settle();

    editQuote(w, '- Ayşe aradı. [[', '- Ayşe iki kez aradı. [[');
    await settle();

    expect(text(w, NOTE)).toMatch(/^- Ayşe iki kez aradı\. \[\[Ayşe\]\] \^ts-[0-9a-f]+\n$/);
  });
});

describe('what must never happen', () => {
  it('never writes into a note the page does not quote, and never into a page for a plain note link', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]] [[Ideas]]\n', undefined, { extra: { 'Ideas.md': 'Fikirler\n' } });

    expect(text(w, 'Ideas.md')).toBe('Fikirler\n');
    expect(w.vault.writes.get('Ideas.md')).toBeUndefined();
  });

  it('does not write the page when a note change leaves its quotes as they were', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n\nAlakasız satır.\n');
    const before = w.vault.writes.get(PAGE);

    w.vault.edit(NOTE, (note) => note.replace('Alakasız', 'Başka alakasız'));
    await settle();

    expect(w.vault.writes.get(PAGE)).toBe(before);
  });

  it('does not touch the note when the person changes the page outside the quotes', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n');
    const before = w.vault.writes.get(NOTE);

    w.vault.edit(PAGE, (page) => `${page}\nKendi paragrafım.\n`);
    await settle();

    expect(w.vault.writes.get(NOTE)).toBe(before);
    expect(text(w, PAGE)).toContain('Kendi paragrafım.');
  });

  it('survives a quote edited after its note was deleted, and drops the quote', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n');

    w.vault.delete(NOTE);
    editQuote(w, 'Ayşe aradı.', 'Ayşe yine aradı.');
    await settle();

    expect(quotes(w)).toHaveLength(0);
  });

  it('leaves an open note alone when its line changed meanwhile (the note wins)', async () => {
    const w = world('Ayşe aradı. [[Ayşe]]\n\nx\n');
    w.openEditor(NOTE).cursorLine = 2;
    w.keeper.refreshAll();
    await settle();

    w.vault.edit(NOTE, (note) => note.replace('aradı', 'aramadı'));
    editQuote(w, 'Ayşe aradı.', 'Ayşe yine aradı.');
    await settle();

    expect(text(w, NOTE).split('\n')[0]).toMatch(/^Ayşe aramadı\. \[\[Ayşe\]\] \^ts-/);
  });

  it('notices a link removed right after start, from the index it read at start', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]] ^ts-11111111\n');
    expect(w.vault.writes.get(NOTE)).toBeUndefined();

    w.vault.edit(NOTE, () => 'Ayşe aradı. ^ts-11111111\n');
    await settle();

    expect(quotes(w)).toHaveLength(0);
  });

  it('refreshes the parent page when only a section is linked, and fills the section page too', async () => {
    const section = 'Topics/Ayşe/Fiyat.md';
    const w = await started('Ayşe aradı. [[Ayşe]]\n', undefined, {
      extra: { [section]: FRONT, 'Prices.md': 'Fiyat sabit. [[Fiyat]]\n', 'Topics/Ayşe/Fiyat/Liste.md': FRONT },
    });
    expect(text(w, section)).toContain('- Fiyat sabit. [[');

    w.vault.edit('Prices.md', (note) => note.replace('sabit', 'değişti'));
    await settle();

    expect(text(w, PAGE)).toContain('### Fiyat\n- Fiyat değişti. [[');
    expect(text(w, PAGE)).not.toContain('### Liste');
  });

  it('does not count its own page write as the person editing: the next change is not held back', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n');

    w.vault.edit(NOTE, (note) => note.replace('aradı', 'aradı bir kez'));
    await vi.advanceTimersByTimeAsync(2100);
    await vi.advanceTimersByTimeAsync(1600);
    w.vault.edit(NOTE, (note) => note.replace('bir kez', 'iki kez'));
    await vi.advanceTimersByTimeAsync(2500);

    expect(quotes(w)[0]).toContain('- Ayşe aradı iki kez. [[');
  });
});

describe('the vault as it really looks', () => {
  it('never writes into a non-markdown file in the topic folder, nor lists a section of a section', async () => {
    const w = await started('Ayşe aradı. [[Ayşe]]\n', undefined, {
      extra: {
        'Topics/photo.png': 'PNG',
        'Topics/Ayşe/Fiyat.md': FRONT,
        'Topics/Ayşe/Fiyat/Liste.md': FRONT,
        'Lists.md': 'Liste hazır. [[Liste]]\n',
      },
    });

    expect(text(w, 'Topics/photo.png')).toBe('PNG');
    expect(text(w, PAGE)).not.toContain('Liste hazır');
    expect(text(w, 'Topics/Ayşe/Fiyat.md')).toContain('### Liste\n- Liste hazır. [[');
  });

  it('writes into the right one of several open notes, at the end of an indented line, once per paragraph', async () => {
    const w = world('  - Ayşe aradı. [[Ayşe]]  \n\nAyşe yazdı. [[Ayşe]]\nAyşe sildi. [[Ayşe]]\n\nson\n', undefined, {
      extra: { 'Other.md': 'Başka not.\n' },
    });
    w.openEditor('Other.md').cursorLine = 0;
    w.openEditor(NOTE).cursorLine = 5;
    w.keeper.refreshAll();
    await settle();

    const lines = text(w, NOTE).split('\n');
    expect(lines[0]).toMatch(/^ {2}- Ayşe aradı\. \[\[Ayşe\]\] \^ts-[0-9a-f]+ {2}$/);
    expect(lines[2]).toBe('Ayşe yazdı. [[Ayşe]]');
    expect(lines[3]).toMatch(/^Ayşe sildi\. \[\[Ayşe\]\] \^ts-[0-9a-f]+$/);
    expect(text(w, NOTE).match(/\^ts-/g)).toHaveLength(2);

    editQuote(w, '- Ayşe yazdı. [[', '- Ayşe yine yazdı. [[');
    await settle();
    expect(text(w, NOTE).split('\n')[2]).toBe('Ayşe yine yazdı. [[Ayşe]]');
    expect(text(w, 'Other.md')).toBe('Başka not.\n');
  });
});
