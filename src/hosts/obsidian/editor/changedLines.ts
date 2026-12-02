import type { ChangeDesc, Text } from '@codemirror/state';

/**
 * The bookkeeping behind the pause trigger, without a view: which stretches
 * of the document were edited since the last run, kept as positions and
 * carried through every later edit so they still point at the same words.
 */

/** One edited stretch, `from` to `to` in the current document. */
export interface ChangedRange {
  from: number;
  to: number;
}

/**
 * The ranges after an edit: the old ones carried through it (widening at both
 * ends, so typing at a range's edge stays inside it), plus what it inserted.
 */
export function recordChanges(ranges: readonly ChangedRange[], changes: ChangeDesc): ChangedRange[] {
  const carried = carryChanges(ranges, changes);
  changes.iterChangedRanges((_fromA, _toA, fromB, toB) => carried.push({ from: fromB, to: toB }));
  return carried;
}

/** The ranges carried through an edit that is not the writer's own, nothing added. */
export function carryChanges(ranges: readonly ChangedRange[], changes: ChangeDesc): ChangedRange[] {
  return ranges.map(({ from, to }) => ({ from: changes.mapPos(from, -1), to: changes.mapPos(to, 1) }));
}

/** The 0-based lines the ranges touch, each once, top to bottom. */
export function changedLines(ranges: readonly ChangedRange[], doc: Text): number[] {
  const lines = new Set<number>();
  for (const { from, to } of ranges) {
    const first = doc.lineAt(Math.min(from, doc.length)).number;
    const last = doc.lineAt(Math.min(to, doc.length)).number;
    for (let line = first; line <= last; line++) lines.add(line - 1);
  }
  return [...lines].sort((a, b) => a - b);
}

/** Whether the 0-based `line` is one the ranges touch: the writer is still on it. */
export function isChangedLine(ranges: readonly ChangedRange[], doc: Text, line: number): boolean {
  return changedLines(ranges, doc).includes(line);
}
