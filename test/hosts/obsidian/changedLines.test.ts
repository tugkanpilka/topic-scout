import { ChangeSet, Text } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import { carryChanges, changedLines, isChangedLine, recordChanges } from '../../../src/hosts/obsidian/editor/changedLines';

const doc = (...lines: string[]) => Text.of(lines);

describe('changed lines', () => {
  it('records a typed word on its line', () => {
    const before = doc('one', 'two', 'three');
    const typing = ChangeSet.of({ from: 7, insert: '!' }, before.length);
    const ranges = recordChanges([], typing);
    expect(changedLines(ranges, typing.apply(before))).toEqual([1]);
  });

  it('carries a recorded line down when a line is added above it', () => {
    const before = doc('one', 'two');
    const ranges = recordChanges([], ChangeSet.of({ from: 7, insert: '!' }, before.length));
    const after = doc('one', 'two!');
    const above = ChangeSet.of({ from: 0, insert: 'zero\n' }, after.length);
    const carried = carryChanges(ranges, above);
    expect(changedLines(carried, above.apply(after))).toEqual([2]);
  });

  it('counts both lines of an Enter and keeps each line once', () => {
    const before = doc('one');
    const enter = ChangeSet.of({ from: 3, insert: '\nt' }, before.length);
    const ranges = recordChanges([], enter);
    const after = enter.apply(before);
    expect(changedLines(ranges, after)).toEqual([0, 1]);
    expect(isChangedLine(ranges, after, 1)).toBe(true);
  });

  it('knows when the caret is on a line nobody touched', () => {
    const before = doc('one', 'two');
    const ranges = recordChanges([], ChangeSet.of({ from: 1, insert: 'x' }, before.length));
    expect(isChangedLine(ranges, doc('oxne', 'two'), 1)).toBe(false);
  });
});
