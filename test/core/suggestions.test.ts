import { describe, expect, it } from 'vitest';

import type { Decision, MemorySnapshot, NoteToPlace } from '../../src/core/model';
import { memoryKey, toSuggestions } from '../../src/core/suggestions';
import { TableOfContents } from '../../src/core/toc';
import { decide, topic } from './fixtures';

const toc = new TableOfContents([topic('a', 'Ayşe'), topic('p', 'Prices')]);
const noMemory: MemorySnapshot = { declined: [], accepted: [] };

function decision(targets: Record<string, string[]>): Decision {
  return {
    targets: new Map(Object.entries(targets)),
    newTopics: [
      { ref: 'new1', name: 'Japan', description: 'The trip', parentRef: undefined },
      { ref: 'new2', name: 'Kyoto', description: 'A city', parentRef: 'new1' },
      { ref: 'new3', name: 'Sales', description: 'Ayşe sales', parentRef: 't1' },
    ],
    dropped: [],
  };
}

describe('toSuggestions', () => {
  it('names existing pages and new ones with their parent chain', () => {
    const suggestions = toSuggestions(decision({ n1: ['t2', 'new2', 'new3'] }), [decide('x')], toc, noMemory);
    expect(suggestions).toEqual([
      { noteId: 'x', target: { kind: 'existing', topicId: 'p', name: 'Prices' } },
      {
        noteId: 'x',
        target: {
          kind: 'new',
          name: 'Kyoto',
          description: 'A city',
          parent: { kind: 'new', name: 'Japan', description: 'The trip' },
        },
      },
      {
        noteId: 'x',
        target: {
          kind: 'new',
          name: 'Sales',
          description: 'Ayşe sales',
          parent: { kind: 'existing', topicId: 'a', name: 'Ayşe' },
        },
      },
    ]);
  });

  it('suggests only for decide notes, matched by alias', () => {
    const notes: NoteToPlace[] = [{ ...decide('c'), role: 'context' }, decide('d')];
    const suggestions = toSuggestions(decision({ n1: ['t1'], n2: ['t2'] }), notes, toc, noMemory);
    expect(suggestions.map((found) => found.noteId)).toEqual(['d']);
  });

  it('leaves out links already there, remembered pairs and unknown aliases', () => {
    const memory = { declined: [memoryKey('x', 'JAPAN')], accepted: [memoryKey('x', ' prices')] };
    const notes = [decide('x', { topicIds: ['a'] })];
    const suggestions = toSuggestions(decision({ n1: ['t1', 't2', 'new1', 't9'] }), notes, toc, memory);
    expect(suggestions).toEqual([]);
  });

  it('keys memory by note id and the name key', () => {
    expect(memoryKey('x', ' İstanbul ')).toBe('x|istanbul');
  });

  it('never loops on a parent cycle handed in', () => {
    const looped: Decision = {
      targets: new Map([['n1', ['new1']]]),
      newTopics: [
        { ref: 'new1', name: 'A', description: '', parentRef: 'new2' },
        { ref: 'new2', name: 'B', description: '', parentRef: 'new1' },
      ],
      dropped: [],
    };
    const [found] = toSuggestions(looped, [decide('x')], toc, noMemory);
    expect(found?.target).toEqual({ kind: 'new', name: 'A', description: '', parent: { kind: 'new', name: 'B', description: '' } });
  });
});
