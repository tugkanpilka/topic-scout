import { describe, expect, it } from 'vitest';

import { linkTargetOf, noteIdOf, partsOfNoteId, relinkLine } from '../../../src/hosts/obsidian/workspace/relink';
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
  it('round-trips a path, a block id and a text key, and links to the block', () => {
    const id = noteIdOf('Daily/2026-12-01', 'ts-a1b2', '0123abcd');
    expect(partsOfNoteId(id)).toEqual({ path: 'Daily/2026-12-01.md', blockId: 'ts-a1b2', textKey: '0123abcd' });
    expect(linkTargetOf(id)).toBe('Daily/2026-12-01#^ts-a1b2');
  });
});

describe('summaryBody', () => {
  it('writes each sentence with links to its notes', () => {
    const body = summaryBody({
      paragraphs: [[{ text: 'Anlaşıldı.', noteIds: ['2026-12-01#^ts-a@k1'] }, { text: 'Pilot ocakta.', noteIds: [] }]],
      dropped: [],
    });
    expect(body).toBe('Anlaşıldı. [[2026-12-01#^ts-a|↗]] Pilot ocakta.');
  });
});
