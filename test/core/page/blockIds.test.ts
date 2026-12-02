import { describe, expect, it } from 'vitest';

import { applyEdit, blockIdFor, blockIdOf, linkEdits, strayIdLines, unusedBlockId, withoutBlockId } from '../../../src/core/page/blockIds';

describe('block ids', () => {
  it('reads and drops a trailing block id only', () => {
    expect(blockIdOf('Met Ayşe [[Ayşe]] ^ts-a1b2')).toBe('ts-a1b2');
    expect(blockIdOf('a ^not-at-end text')).toBeUndefined();
    expect(withoutBlockId('Met Ayşe ^ts-a1b2  ')).toBe('Met Ayşe');
  });

  it('makes ids Obsidian accepts', () => {
    expect(blockIdFor('0123abcd4567ef')).toBe('ts-0123abcd');
    expect(blockIdFor('ab#2')).toMatch(/^ts-[A-Za-z0-9-]+$/);
  });

  it('keeps a copy number, so two identical paragraphs never share an id', () => {
    expect(blockIdFor('0123abcd4567ef#2')).toBe('ts-0123abcd-2');
    expect(blockIdFor('0123abcd4567ef#3')).not.toBe(blockIdFor('0123abcd4567ef#2'));
  });

  it("finds the plugin's own ids that are no longer on their block's last line", () => {
    const lines = ['a ^ts-1', 'b ^own', 'c ^ts-2', 'd ^ts-3'];
    const blocks = [{ line: 0, end: 2 }, { line: 1, end: 2 }, { line: 2, end: 2 }, { line: 3, end: 3 }];
    expect(strayIdLines(lines, blocks)).toEqual([0]);
  });

  it('picks the next free id when the file already uses one', () => {
    expect(unusedBlockId('ts-a', new Set())).toBe('ts-a');
    expect(unusedBlockId('ts-a', new Set(['ts-a', 'ts-a-2']))).toBe('ts-a-3');
  });

  const apply = (lines: string[], place: { line: number; end: number }, link: string) => {
    const result = [...lines];
    for (const edit of linkEdits(result, place, link, 'ts-new')) result[edit.line] = applyEdit(result[edit.line] ?? '', edit);
    return result;
  };

  it('adds the link before an existing id, or the link and a new id', () => {
    expect(apply(['Ayşe ile konuştuk.'], { line: 0, end: 0 }, '[[Ayşe]]')).toEqual(['Ayşe ile konuştuk. [[Ayşe]] ^ts-new']);
    expect(apply(['東京で会った ^ts-old'], { line: 0, end: 0 }, '[[東京]]')).toEqual(['東京で会った [[東京]] ^ts-old']);
  });

  it('puts the id on the last line of a paragraph written over several lines', () => {
    const lines = ['Ayşe ile konuştuk.', 'Anlaştık, ocakta başlıyoruz.'];
    expect(apply(lines, { line: 0, end: 1 }, '[[Ayşe]]')).toEqual(['Ayşe ile konuştuk. [[Ayşe]]', 'Anlaştık, ocakta başlıyoruz. ^ts-new']);
  });
});
