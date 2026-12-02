import { describe, expect, it } from 'vitest';

import { applyEdits, blockIdFor, blockIdOf, linkEdits, withoutBlockId } from '../../../src/hosts/obsidian/workspace/blockIds';

describe('block ids', () => {
  it('reads and drops a trailing block id only', () => {
    expect(blockIdOf('Met Ayşe [[Ayşe]] ^ts-a1b2')).toBe('ts-a1b2');
    expect(blockIdOf('a ^not-at-end text')).toBeUndefined();
    expect(withoutBlockId('Met Ayşe ^ts-a1b2  ')).toBe('Met Ayşe');
  });

  it('makes ids Obsidian accepts', () => {
    expect(blockIdFor('0123abcd4567ef#2')).toBe('ts-0123abcd');
    expect(blockIdFor('ab#2')).toMatch(/^ts-[A-Za-z0-9-]+$/);
  });

  it('adds the link before an existing id, or the link and a new id', () => {
    const line = 'Ayşe ile konuştuk.';
    expect(applyEdits(line, linkEdits(line, '[[Ayşe]]', 'ts-new'))).toBe('Ayşe ile konuştuk. [[Ayşe]] ^ts-new');
    const withId = '東京で会った ^ts-old';
    expect(applyEdits(withId, linkEdits(withId, '[[東京]]', 'ts-new'))).toBe('東京で会った [[東京]] ^ts-old');
  });
});
