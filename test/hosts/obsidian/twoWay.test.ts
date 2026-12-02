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

type World = ReturnType<typeof fakeApp> & { keeper: NotesKeeper; backSync: BackSync };

function world(note: string, page = FRONT): World {
  const app = fakeApp();
  app.vault.seed(PAGE, page);
  app.vault.seed(NOTE, note);
  app.metadataCache.reindex();
  const writes = new PageWrites();
  const isTopicPage = (path: string) => path.startsWith('Topics/');
  const keeper = new NotesKeeper({
    app: app as unknown as App,
    linkedNotes: new LinkedNotes(app as unknown as App, isTopicPage),
    isTopicPage,
    topicFolder: () => 'Topics',
    enabled: () => true,
    heading: 'Notes',
    formatDay: (day) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`,
    writes,
  });
  const backSync = new BackSync({
    app: app as unknown as App,
    isTopicPage,
    topicPages: () => keeper.topicPages(),
    writes,
    refreshLater: (path) => keeper.schedule(path),
  });
  keeper.start(fakePlugin() as unknown as Plugin);
  backSync.start(fakePlugin() as unknown as Plugin);
  return Object.assign(app, { keeper, backSync });
}

/** Lets every pending refresh and sync run, as minutes passing would. */
async function settle(): Promise<void> {
  for (let round = 0; round < 6; round++) await vi.advanceTimersByTimeAsync(5000);
}

async function started(note: string, page?: string): Promise<World> {
  const w = world(note, page);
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
