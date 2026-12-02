import { describe, expect, it } from 'vitest';

import { selectNotes } from '../../src/core/selectNotes';
import { note } from './fixtures';

const notes = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => note(id));

function roles(changed: string[]): string[] {
  return selectNotes(notes, new Set(changed)).map((picked) => `${picked.id}:${picked.role}`);
}

describe('selectNotes', () => {
  it('sends a changed note with up to three notes above it', () => {
    expect(roles(['f'])).toEqual(['c:context', 'd:context', 'e:context', 'f:decide']);
  });

  it('keeps a changed note as decide and reading order', () => {
    expect(roles(['b', 'd'])).toEqual(['a:context', 'b:decide', 'c:context', 'd:decide']);
  });

  it('sends nothing when nothing changed', () => {
    expect(roles([])).toEqual([]);
  });
});
