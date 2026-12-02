import { describe, expect, it } from 'vitest';

import { dayFromName, notesBody, withNotesSection } from '../../../src/hosts/obsidian/pages/notesSection';
import type { NoteRef } from '../../../src/hosts/obsidian/pages/notesSection';

const day = (text: string) => new Date(`${text}T00:00:00`);
const pad = (value: number) => String(value).padStart(2, '0');
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const older: NoteRef = { linkPath: '2026-11-18', blockId: 'ts-a', day: day('2026-11-18'), line: 3, text: 'a', textKey: 'ka' };
const newer: NoteRef = { linkPath: '2026-12-01', blockId: 'ts-b', day: day('2026-12-01'), line: 0, text: 'b', textKey: 'kb' };
const section: NoteRef = { linkPath: 'Meeting notes Acme', blockId: 'ts-c', day: day('2026-11-20'), line: 2, text: 'c', textKey: 'kc' };

describe('notesBody', () => {
  it('lists the page own notes newest first, then each section under its heading', () => {
    const body = notesBody(
      [{ notes: [older, newer] }, { heading: 'Fiyat', notes: [section] }, { heading: 'Empty', notes: [] }],
      (date) => iso(date),
    );

    expect(body).toBe(
      [
        '- 2026-12-01: b [[2026-12-01#^ts-b|↗]]',
        '- 2026-11-18: a [[2026-11-18#^ts-a|↗]]',
        '',
        '### Fiyat',
        '- 2026-11-20: c [[Meeting notes Acme#^ts-c|↗]]',
      ].join('\n'),
    );
  });
});

describe('withNotesSection', () => {
  const page = '---\ndescription: "Müşteri"\naliases: []\n---\nAyşe hakkında kendi notum.\n';

  it('adds the part after the front matter and keeps the person own text below it', () => {
    const result = withNotesSection(page, '- x', 'Notlar');

    expect(result).toBe(
      '---\ndescription: "Müşteri"\naliases: []\n---\n## Notlar\n<!-- topic-scout:notes -->\n- x\n<!-- /topic-scout:notes -->\n\nAyşe hakkında kendi notum.\n',
    );
  });

  it('replaces only the marked part the second time', () => {
    const once = withNotesSection(page, '- x', 'Notlar');

    const twice = withNotesSection(once, '- y', 'Notlar');

    expect(twice).toBe(once.replace('- x', '- y'));
  });

  it('works on a page without front matter', () => {
    expect(withNotesSection('', '- x', 'Notes')).toBe('## Notes\n<!-- topic-scout:notes -->\n- x\n<!-- /topic-scout:notes -->\n');
  });
});

describe('dayFromName', () => {
  it('reads a daily note name and nothing else', () => {
    expect(dayFromName('2026-12-01')?.getDate()).toBe(1);
    expect(dayFromName('Meeting notes Acme')).toBeUndefined();
  });
});
