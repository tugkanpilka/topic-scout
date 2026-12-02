import { describe, expect, it } from 'vitest';

import { lineWithBlockId, noteIdOf, partsOfNoteId, relinkLine } from '../../../src/hosts/obsidian/workspace/relink';
import { summaryBody } from '../../../src/hosts/obsidian/pages/summarySection';

describe('relinkLine', () => {
  it('points only the old topic link at the new one, in place', () => {
    const line = 'Fiyatta indirim [[Ayşe]] [[Acme|şirket]] ^ts-a';
    expect(relinkLine(line, (target) => target === 'Ayşe', '[[Topics/Ayşe/Fiyat|Fiyat]]')).toBe(
      'Fiyatta indirim [[Topics/Ayşe/Fiyat|Fiyat]] [[Acme|şirket]] ^ts-a',
    );
  });

  it('never touches an embed', () => {
    expect(relinkLine('![[Ayşe]]', () => true, '[[X]]')).toBe('![[Ayşe]]');
  });
});

describe('note ids', () => {
  it('round-trips a path and a block id, and finds the line', () => {
    const id = noteIdOf('Daily/2026-12-01', 'ts-a1b2');
    expect(partsOfNoteId(id)).toEqual({ path: 'Daily/2026-12-01.md', blockId: 'ts-a1b2' });
    expect(lineWithBlockId(['a', 'b [[X]] ^ts-a1b2', 'c'], 'ts-a1b2')).toBe(1);
  });
});

describe('summaryBody', () => {
  it('writes each sentence with links to its notes', () => {
    const body = summaryBody({
      paragraphs: [[{ text: 'Anlaşıldı.', noteIds: ['2026-12-01#^ts-a'] }, { text: 'Pilot ocakta.', noteIds: [] }]],
      dropped: [],
    });
    expect(body).toBe('Anlaşıldı. [[2026-12-01#^ts-a|↗]] Pilot ocakta.');
  });
});
