import { describe, expect, it } from 'vitest';

import { dayFromName, notesBody, withNotesSection } from '../../../src/core/page/notesSection';
import type { NoteRef } from '../../../src/core/page/notesSection';
import { quotedLine, readQuotedLine, sourcePathOf } from '../../../src/core/page/quotedLine';

const day = (text: string) => new Date(`${text}T00:00:00`);
const pad = (value: number) => String(value).padStart(2, '0');
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const older: NoteRef = { linkPath: '2026-11-18', blockId: 'ts-a', day: day('2026-11-18'), line: 3, text: 'a', words: 'a', textKey: 'ka' };
const newer: NoteRef = { linkPath: '2026-12-01', blockId: 'ts-b', day: day('2026-12-01'), line: 0, text: 'b', words: 'b', textKey: 'kb' };
const section: NoteRef = { linkPath: 'Meeting notes Acme', blockId: 'ts-c', day: day('2026-11-20'), line: 2, text: 'c', words: 'c', textKey: 'kc' };

describe('notesBody', () => {
  it('lists the page own notes newest first, then each section under its heading', () => {
    const body = notesBody(
      [{ notes: [older, newer] }, { heading: 'Fiyat', notes: [section] }, { heading: 'Empty', notes: [] }],
      (date) => iso(date),
    );

    expect(body).toBe(
      [
        '- b [[2026-12-01#^ts-b|2026-12-01]] %%kb%%',
        '- a [[2026-11-18#^ts-a|2026-11-18]] %%ka%%',
        '',
        '### Fiyat',
        '- c [[Meeting notes Acme#^ts-c|2026-11-20]] %%kc%%',
      ].join('\n'),
    );
  });
});

describe('withNotesSection', () => {
  const page = '---\ndescription: "Müşteri"\naliases: []\n---\nAyşe hakkında kendi notum.\n';
  const first = quotedLine('1 Ara 2026', 'Ayşe indirim istedi.', '2026-12-01#^ts-a', 'a1');
  const second = quotedLine('2 Ara 2026', 'Pilot ocakta.', '2026-12-02#^ts-b', 'b2');

  it('adds the part after the front matter and keeps the person own text below it', () => {
    const result = withNotesSection(page, first, 'Notlar');

    expect(result).toBe(
      `---\ndescription: "Müşteri"\naliases: []\n---\n## Notlar\n<!-- topic-scout:notes -->\n${first}\n<!-- /topic-scout:notes -->\n\nAyşe hakkında kendi notum.\n`,
    );
  });

  it('replaces only the marked part the second time', () => {
    const once = withNotesSection(page, first, 'Notlar');

    expect(withNotesSection(once, second, 'Notlar')).toBe(once.replace(first, second));
  });

  it('keeps a line the person wrote inside the part, just below it', () => {
    const once = withNotesSection(page, first, 'Notlar');
    const edited = once.replace(first, `${first}\nKendi eklediğim satır`);

    const result = withNotesSection(edited, second, 'Notlar');

    expect(result).toContain(`${second}\n<!-- /topic-scout:notes -->\nKendi eklediğim satır\n`);
  });

  it('leaves a page without notes as it is, instead of adding an empty part', () => {
    const page = '---\ndescription: x\n---\nMy own text\n';

    expect(withNotesSection(page, '', 'Notes')).toBe(page);
    expect(withNotesSection(`${page}<!-- topic-scout:notes -->\nold\n<!-- /topic-scout:notes -->\n`, '', 'Notes')).toContain('<!-- topic-scout:notes -->\n\n<!-- /topic-scout:notes -->');
  });

  it('works on a page without front matter', () => {
    expect(withNotesSection('', first, 'Notes')).toBe(`## Notes\n<!-- topic-scout:notes -->\n${first}\n<!-- /topic-scout:notes -->\n`);
  });
});

describe('quoted lines', () => {
  it('reads back what it wrote, including edited words with links in them', () => {
    const line = quotedLine('25 Kas 2026', 'Ayşe [[Acme]] için indirim istedi.', '2026-11-25#^ts-x', '0a1b');
    expect(readQuotedLine(line)).toEqual({ words: 'Ayşe [[Acme]] için indirim istedi.', target: '2026-11-25#^ts-x', key: '0a1b' });
    expect(readQuotedLine(line.replace('indirim', 'büyük indirim'))?.words).toBe('Ayşe [[Acme]] için büyük indirim istedi.');
    expect(readQuotedLine('- my own bullet')).toBeUndefined();
    expect(sourcePathOf('Daily/2026-11-25#^ts-x')).toBe('Daily/2026-11-25.md');
  });
});

describe('dayFromName', () => {
  it('reads a daily note name and nothing else', () => {
    expect(dayFromName('2026-12-01')?.getDate()).toBe(1);
    expect(dayFromName('Meeting notes Acme')).toBeUndefined();
  });
});

describe('a quote whose hidden id was broken off', () => {
  it('is replaced by the fresh quote, never kept as a copy', () => {
    const fresh = '- Toplantı salı. [[Edge/2026-12-13#^ts-1|Dec 13, 2026]] %%1c02%%';
    const page = `## Notes\n<!-- topic-scout:notes -->\n- Toplantı salı. [[Edge/2026-12-13#^ts-1|Dec 13, 2026]]\nbenim satırım\n<!-- /topic-scout:notes -->\n`;
    expect(withNotesSection(page, fresh, 'Notes')).toBe(`## Notes\n<!-- topic-scout:notes -->\n${fresh}\n<!-- /topic-scout:notes -->\nbenim satırım\n`);
  });

  it('is replaced after a move rewrote its link, even when the rewrite left junk behind', () => {
    const fresh = '- Dokuz. [[Edge/Old/2026-12-20#^ts-05|Dec 20, 2026]] %%05a1%%';
    const broken = '- Dokuz. [[2026-12-20#^ts-05|Dec 20, 2026]]26]] %%05a1%%';
    const page = `<!-- topic-scout:notes -->\n${broken}\n<!-- /topic-scout:notes -->\n`;
    expect(withNotesSection(page, fresh, 'Notes')).toBe(`<!-- topic-scout:notes -->\n${fresh}\n<!-- /topic-scout:notes -->\n`);
  });

  it("keeps the person's own line that links to some other block", () => {
    const fresh = '- Dokuz. [[Edge/2026-12-20#^ts-05|Dec 20, 2026]] %%05a1%%';
    const own = 'bkz. [[2026-12-21#^ts-99|dün]]';
    const page = `<!-- topic-scout:notes -->\n${own}\n<!-- /topic-scout:notes -->\n`;
    expect(withNotesSection(page, fresh, 'Notes')).toBe(`<!-- topic-scout:notes -->\n${fresh}\n<!-- /topic-scout:notes -->\n${own}\n`);
  });
});
