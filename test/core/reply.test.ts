import { describe, expect, it } from 'vitest';

import { parseDecision } from '../../src/core/reply';
import { readEntryAlias, readNoteAlias } from '../../src/core/reply/aliases';
import { TableOfContents } from '../../src/core/toc';
import { note, topic } from './fixtures';

const toc = new TableOfContents([topic('a', 'Ayşe'), topic('s', 'Sales', { parentId: 'a' })]);
const notes = [note('x'), note('y')];

function droppedFor(reply: unknown): string[] {
  return parseDecision(reply, toc, notes).dropped;
}

describe('parseDecision', () => {
  it.each([null, 'text', 42, ['n1']])('reads %j as an empty decision', (raw) => {
    const decision = parseDecision(raw, toc, notes);
    expect([...decision.targets]).toEqual([['n1', []], ['n2', []]]);
    expect(decision.newTopics).toEqual([]);
    expect(decision.dropped).toEqual(['reply is not an object']);
  });

  it('drops nothing from a clean reply', () => {
    expect(droppedFor({ new_entries: [], placements: [{ note: 'n1', entries: ['t1'] }] })).toEqual([]);
  });

  it('says why each thing was thrown away', () => {
    const dropped = droppedFor({
      new_entries: [
        'junk',
        { ref: 'new1', title: 'Kyoto', parent: 'new9', description: '' },
        { ref: 'new1', title: 'Osaka', parent: '' },
        { ref: 't1', title: 'Other', parent: '' },
        { ref: 'new2', title: 'ayşe', parent: '' },
        { ref: 'new3', title: '' },
        { ref: 'new4', title: 'Unused', parent: '' },
        { ref: 'new5', title: 'Loop A', parent: 'new6' },
        { ref: 'new6', title: 'Loop B', parent: 'new5' },
      ],
      placements: [
        { note: 'n7', entries: ['t1'] },
        { note: 'n1', entries: ['t9', 't1', 't2', 'new1', 'new6'] },
        { note: 'n2', entries: [], continues: 'n2' },
      ],
    });
    expect(dropped).toEqual([
      '1 new entry item(s): not an object',
      'new entry new1: repeated ref',
      "new entry t1: ref is an existing entry's id",
      'new entry new2 "ayşe": named like t1, filed there',
      'new entry without a ref or a title',
      'new entry new1: unknown parent new9, made top-level',
      'new entry new5: parent new6 closes a cycle, made top-level',
      'placement for unknown note n7',
      'unknown entry t9',
      'n2: continues n2, which is not an earlier note',
      'n1: a page dropped for its own section',
      'new entry new4: no note uses it',
    ]);
  });

  it('reads entries given as a string or an object the way the Backend does', () => {
    const decision = parseDecision(
      { placements: [{ note: 'n1', entries: 't1' }, { note: 'n2', entries: { t1: true } }] },
      toc,
      notes,
    );
    expect(decision.targets.get('n1')).toEqual([]);
    expect(decision.targets.get('n2')).toEqual(['t1']);
  });
});

describe('reply aliases', () => {
  it('finds a note id inside an echoed line, Unicode word edges included', () => {
    expect(readNoteAlias('[n3] (task) text')).toBe('n3');
    expect(readNoteAlias('çn3')).toBe('çn3');
    expect(readNoteAlias(undefined)).toBe('');
  });

  it('reads an entry id from "[t4] Title" and keeps anything else whole', () => {
    expect(readEntryAlias('[t4] Title')).toBe('t4');
    expect(readEntryAlias(' [new2] ')).toBe('new2');
    expect(readEntryAlias('Some title')).toBe('Some title');
  });
});
