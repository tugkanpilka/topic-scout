import { describe, expect, it } from 'vitest';

import instruction from '../../shared/editor/editor-instruction.md';
import schema from '../../shared/editor/editor-schema.json';
import type { PageNote, PageView } from '../../src/core/model';
import { buildPageEditPrompt, ONLY_NEW_SECTIONS, parsePageEdit } from '../../src/core/pageEdit';
import { topic } from './fixtures';

const page = topic('p', 'Ayşe', { description: 'Ayşe Yılmaz, the architect.' });
const kitchen = topic('k', 'Mutfak', { parentId: 'p', formerNames: ['Kitchen'] });
const tiles = topic('tl', 'タイル', { parentId: 'k' });

function pageNote(id: string, text: string, extra: Partial<PageNote> = {}): PageNote {
  return { id, text, day: '2026-11-0' + ((id.length % 9) + 1), ...extra };
}

/** n1–n6 on the page, n7–n10 in Mutfak, n11 in タイル. */
const view: PageView = {
  topic: page,
  sections: [kitchen, tiles],
  notes: [
    pageNote('a1', 'Ayşe sent the first sketches.', { day: '2026-11-01' }),
    pageNote('a2', 'Ayşe ile bahçe planını konuştuk.', { day: '2026-11-02' }),
    pageNote('a3', '庭の木は三本残す。', { day: '2026-11-03' }),
    pageNote('a4', 'Garden budget: 40,000 TL.', { day: '2026-11-04' }),
    pageNote('a5', 'Ayşe is away until Friday.', { day: undefined }),
    pageNote('a6', 'Bahçe sulaması otomatik olacak.', { day: '2026-11-05' }),
    pageNote('k1', 'Mutfak dolapları meşe.', { sectionId: 'k', day: '2026-11-06' }),
    pageNote('k2', 'The worktop is granite.', { sectionId: 'k', day: '2026-11-07' }),
    pageNote('k3', '冷蔵庫は左側。', { sectionId: 'k', day: '2026-11-08' }),
    pageNote('k4', 'Evye pencerenin önünde.', { sectionId: 'k', day: '2026-11-09' }),
    pageNote('t1', 'タイルは白。', { sectionId: 'tl', day: '2026-11-10' }),
    pageNote('e1', '   ', { day: '2026-11-11' }),
  ],
};

describe('buildPageEditPrompt', () => {
  it('sends the shared instruction and schema', () => {
    const request = buildPageEditPrompt(view);
    expect(request.system).toBe(instruction);
    expect(request.schema).toEqual(schema);
  });

  it('renders the page as an outline with its notes under the entry they are filed on', () => {
    expect(buildPageEditPrompt(view).prompt).toBe(
      [
        '## The wiki',
        '- [t1] Ayşe — Ayşe Yılmaz, the architect. (6 notes here)',
        '    [n1] (2026-11-01) Ayşe sent the first sketches.',
        '    [n2] (2026-11-02) Ayşe ile bahçe planını konuştuk.',
        '    [n3] (2026-11-03) 庭の木は三本残す。',
        '    [n4] (2026-11-04) Garden budget: 40,000 TL.',
        '    [n5] (undated) Ayşe is away until Friday.',
        '    [n6] (2026-11-05) Bahçe sulaması otomatik olacak.',
        '  - [t2] Mutfak — Mutfak description (4 notes here)',
        '      [n7] (2026-11-06) Mutfak dolapları meşe.',
        '      [n8] (2026-11-07) The worktop is granite.',
        '      [n9] (2026-11-08) 冷蔵庫は左側。',
        '      [n10] (2026-11-09) Evye pencerenin önünde.',
        '    - [t3] タイル — タイル description (1 note here)',
        '        [n11] (2026-11-10) タイルは白。',
      ].join('\n'),
    );
  });

  it('hangs a section whose parent is not shown under the page, and files its unknown-section notes there', () => {
    const lost: PageView = {
      topic: topic('p', 'Ayşe', { parentId: 'elsewhere' }),
      sections: [topic('s', 'Bahçe', { parentId: 'gone' })],
      notes: [pageNote('x', 'Lost note.', { sectionId: 'gone', day: '2026-11-01' })],
    };
    expect(buildPageEditPrompt(lost).prompt).toBe(
      [
        '## The wiki',
        '- [t1] Ayşe — Ayşe description (1 note here)',
        '    [n1] (2026-11-01) Lost note.',
        '  - [t2] Bahçe — Bahçe description (0 notes here)',
      ].join('\n'),
    );
  });
});

describe('parsePageEdit', () => {
  const section = (under: string, title: string, notes: string[]) => ({ under, title, description: `${title}.`, notes });

  it('keeps a new section under the page, mapping note aliases back to ids', () => {
    const plan = parsePageEdit({ merges: [], moves: [], new_sections: [section('t1', 'Bahçe', ['n2', '[n3]', 'n6'])] }, view);
    expect(plan.newSections).toEqual([{ name: 'Bahçe', description: 'Bahçe.', noteIds: ['a2', 'a3', 'a6'] }]);
    expect(plan.dropped).toEqual([]);
  });

  it('keeps a section under a section, whose notes all sit on that section', () => {
    const longer = { ...view, notes: [...view.notes, pageNote('k5', 'Fırın ankastre.', { sectionId: 'k' })] };
    const plan = parsePageEdit({ new_sections: [section('[t2] Mutfak', '家電', ['n7', 'n8', 'n9'])] }, longer);
    expect(plan.newSections).toEqual([{ name: '家電', description: '家電.', noteIds: ['k1', 'k2', 'k3'] }]);
    expect(parsePageEdit({ new_sections: [section('t2', '家電', ['n7', 'n8', 'n9'])] }, view).dropped).toEqual([
      'new section "家電" under t2: leaves fewer than 2 notes on the entry',
    ]);
  });

  it('drops merges and moves with their reason', () => {
    const plan = parsePageEdit({ merges: [{ keep: 't1', absorb: 't2' }], moves: [{ entry: 't3', under: 't1' }] }, view);
    expect(plan).toEqual({ newSections: [], dropped: [`merge: ${ONLY_NEW_SECTIONS}`, `move: ${ONLY_NEW_SECTIONS}`] });
  });

  it('drops a section under an entry two levels deep or unknown', () => {
    const plan = parsePageEdit({ new_sections: [section('t3', 'Renk', ['n11']), section('t9', 'X', ['n1', 'n2', 'n3'])] }, view);
    expect(plan.newSections).toEqual([]);
    expect(plan.dropped).toEqual([
      'new section "Renk" under t3: a page goes at most two levels of sections deep',
      'new section "X" under t9: not the page or one of its sections',
    ]);
  });

  it('drops a section named like the page or a section, by name key and former name', () => {
    const items = [section('t1', ' AYŞE ', ['n1', 'n2', 'n3']), section('t1', 'kitchen', ['n1', 'n2', 'n3']), section('t1', 'たいる', ['n1'])];
    const plan = parsePageEdit({ new_sections: items }, view);
    expect(plan.newSections).toEqual([]);
    expect(plan.dropped.slice(0, 2)).toEqual([
      'new section "AYŞE" under t1: named like the page or another section',
      'new section "kitchen" under t1: named like the page or another section',
    ]);
  });

  it('needs three notes filed directly on the entry, each counted once', () => {
    const plan = parsePageEdit({ new_sections: [section('t1', 'Bahçe', ['n2', 'n2', 'n7', 'n99', 'n6'])] }, view);
    expect(plan.newSections).toEqual([]);
    expect(plan.dropped).toEqual([
      'note n7: not filed directly on t1',
      'note n99: not filed directly on t1',
      'new section "Bahçe" under t1: fewer than 3 of its notes',
    ]);
  });

  it('leaves the entry two notes and never gives a note to two sections', () => {
    const items = [section('t1', 'Bahçe', ['n2', 'n3', 'n6']), section('t1', 'Garden', ['n3', 'n4', 'n5', 'n1'])];
    const plan = parsePageEdit({ new_sections: items }, view);
    expect(plan.newSections.map((kept) => kept.name)).toEqual(['Bahçe']);
    expect(plan.dropped).toEqual(['new section "Garden" under t1: leaves fewer than 2 notes on the entry']);
  });

  it('drops a second section with the same name as an earlier one', () => {
    const items = [section('t1', 'Bahçe', ['n2', 'n3', 'n6']), section('t2', 'bahçe', ['n7', 'n8', 'n9'])];
    expect(parsePageEdit({ new_sections: items }, view).newSections).toHaveLength(1);
  });

  it('never throws on a malformed reply', () => {
    expect(parsePageEdit('nope', view)).toEqual({ newSections: [], dropped: ['reply is not an object'] });
    const plan = parsePageEdit({ new_sections: ['x', { under: 't1', title: '', notes: 'n1' }] }, view);
    expect(plan.newSections).toEqual([]);
    expect(plan.dropped).toEqual(['1 new section item(s): not an object', 'new section "" under t1: no name']);
  });
});
