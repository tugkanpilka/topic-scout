/**
 * Edge cases the mutation run showed were unchecked, for the pure helpers
 * under the two-way "Notes" part.
 */
import { describe, expect, it } from 'vitest';

import { dayFromName, markedPart, notesBody, withMarkedPart } from '../../../src/hosts/obsidian/pages/notesSection';
import { PageWrites } from '../../../src/hosts/obsidian/pages/pageWrites';
import { editedQuotes, quotedLine, readQuotedLine, sourcePathOf } from '../../../src/hosts/obsidian/pages/quotedLine';
import { applyEdit, blockIdFor, blockIdOf, linkEdits } from '../../../src/hosts/obsidian/workspace/blockIds';
import { placeOfNote, plainText, readBlocks, withLinkAppended } from '../../../src/hosts/obsidian/workspace/paragraphs';
import { partsOf, withWords } from '../../../src/hosts/obsidian/workspace/sourceLine';
import { fingerprint } from '../../../src/core/fingerprint';

describe('marked parts', () => {
  it('reads nothing when the markers are missing or in the wrong order', () => {
    expect(markedPart('no markers', 'notes')).toBe('');
    expect(markedPart('<!-- /topic-scout:notes -->x<!-- topic-scout:notes -->', 'notes')).toBe('');
    expect(markedPart('<!-- topic-scout:notes -->\nx\n<!-- /topic-scout:notes -->', 'notes')).toBe('\nx\n');
  });

  it('replaces a part that starts the page, and adds one after front matter only at the top', () => {
    const atTop = '<!-- topic-scout:summary -->\nold\n<!-- /topic-scout:summary -->\nrest';
    expect(withMarkedPart(atTop, 'summary', 'new')).toBe('<!-- topic-scout:summary -->\nnew\n<!-- /topic-scout:summary -->\nrest');
    const ruleLater = 'Text\n---\nnot front matter\n---\n';
    expect(withMarkedPart(ruleLater, 'summary', 's')).toBe(`<!-- topic-scout:summary -->\ns\n<!-- /topic-scout:summary -->\n\n${ruleLater}`);
  });

  it('drops the blank lines between front matter and the text it moves down', () => {
    expect(withMarkedPart('---\na: 1\n---\n\n\nText', 'summary', 's')).toBe('---\na: 1\n---\n<!-- topic-scout:summary -->\ns\n<!-- /topic-scout:summary -->\n\nText');
  });

  it('trims the body so a page with only section notes does not start blank', () => {
    const note = { linkPath: 'n', blockId: 'ts-a', day: new Date(2026, 0, 2), line: 0, text: 'x', words: 'x', textKey: 'ab' };
    expect(notesBody([{ notes: [] }, { heading: 'Fiyat', notes: [note] }], () => 'd')).toBe('### Fiyat\n- x [[n#^ts-a|d]] %%ab%%');
  });

  it('reads only a whole daily-note name as a date', () => {
    expect(dayFromName('2026-11-25 meeting')).toBeUndefined();
    expect(dayFromName('notes 2026-11-25')).toBeUndefined();
    expect(dayFromName('2026-11-25')).toEqual(new Date(2026, 10, 25));
  });
});

describe('quoted lines, strictly', () => {
  it('reads keys of any copy number and nothing after the marker', () => {
    expect(readQuotedLine('- a [[n#^x|d]] %%ab12#10%%')?.key).toBe('ab12#10');
    expect(readQuotedLine('- a [[n#^x|d]] %%ab12%% more')).toBeUndefined();
    expect(readQuotedLine('-a [[n#^x|d]] %%ab12%%')).toBeUndefined();
    expect(readQuotedLine('x - a [[n#^x|d]] %%ab12%%')).toBeUndefined();
    expect(readQuotedLine('-   spaced   words   [[n#^x|d]]   %%ab12%%')?.words).toBe('spaced   words');
  });

  it('compares the words with the key without its copy number, and skips words of spaces only', () => {
    const fp = (words: string) => (words === 'same' ? 'ab' : 'cd');
    const part = ['- same [[n#^x|d]] %%ab#2%%', '-    [[n#^x|d]] %%ab%%', '- other [[n#^x|d]] %%ab#2%%'].join('\n');
    expect(editedQuotes(part, fp).map((quote) => quote.words)).toEqual(['other']);
  });

  it('finds the source of a target with or without a block', () => {
    expect(sourcePathOf('Daily/n#^ts-a')).toBe('Daily/n.md');
    expect(sourcePathOf('Daily/n')).toBe('Daily/n.md');
    expect(quotedLine('d', 'w', 't#^x', 'k')).toBe('- w [[t#^x|d]] %%k%%');
  });
});

describe('page writes timing', () => {
  it('counts an edit exactly the quiet time ago as over', () => {
    const writes = new PageWrites();
    writes.personEdited('p', 0);
    expect(writes.editedWithin('p', 4000, 3999)).toBe(true);
    expect(writes.editedWithin('p', 4000, 4000)).toBe(false);
  });
});

describe('source line parts', () => {
  it('keeps every kind of mark in front', () => {
    expect(partsOf('>  > - [x]   done [[A]]').head).toBe('>  > - [x]   ');
    expect(partsOf('12)  twelve').head).toBe('12)  ');
    expect(partsOf('+\ttab item').head).toBe('+\t');
    expect(partsOf('-no space').head).toBe('');
    expect(partsOf('- [ ]no space').head).toBe('- ');
  });

  it('keeps every link and the block id at the end, and only those', () => {
    expect(partsOf('a [[B]] [[C]]  ^ts-1  ').tail).toBe(' [[B]] [[C]]  ^ts-1  ');
    expect(partsOf('a [[B]] mid ^ts-1').tail).toBe(' ^ts-1');
    expect(partsOf('a ![[img.png]]').tail).toBe('');
    expect(partsOf('a^ts-1').tail).toBe('');
  });

  it('trims the new words', () => {
    expect(withWords('- old [[A]]', '  new  ')).toBe('- new [[A]]');
  });
});

describe('block ids and link edits', () => {
  it('turns every character Obsidian refuses into a dash', () => {
    expect(blockIdFor('ab#2xyz')).toBe('ts-ab-2xyz');
    expect(blockIdOf('a  ^ts-1')).toBe('ts-1');
    expect(blockIdOf('a^ts-1')).toBeUndefined();
  });

  it('applies edits on two lines in either order', () => {
    const lines = ['one', 'two'];
    const edits = linkEdits(lines, { line: 0, end: 1 }, '[[A]]', 'ts-n');
    expect(edits.map((edit) => edit.line)).toEqual([0, 1]);
    expect(lines.map((line, index) => edits.filter((edit) => edit.line === index).reduce(applyEdit, line))).toEqual(['one [[A]]', 'two ^ts-n']);
  });
});

describe('reading notes, strictly', () => {
  it('needs front matter fences that are the whole line', () => {
    expect(readBlocks('--- x\nHello').map((block) => block.content)).toEqual(['--- x', 'Hello']);
    expect(readBlocks('---\na: 1\n...\nHello').map((block) => block.content)).toEqual(['Hello']);
    // Never closed: read as text, the opening rule skipped like any rule.
    expect(readBlocks('---\na: 1\n--- x\nHello').map((block) => block.content)).toEqual(['a: 1', '--- x', 'Hello']);
  });

  it('treats only real headings as headings', () => {
    const blocks = readBlocks('#tag line\n####### seven\n#\nunder empty\n   ## Indented\nx');
    expect(blocks.map((block) => [block.content, block.heading])).toEqual([
      ['#tag line', undefined],
      ['####### seven', undefined],
      ['under empty', ''],
      ['x', 'Indented'],
    ]);
  });

  it('skips lines of spaces and tabs, and code fenced with tildes until tildes close it', () => {
    expect(readBlocks('a\n \t \n~~~\n```\nstill code\n~~~\nb').map((block) => block.content)).toEqual(['a', 'b']);
    expect(readBlocks('  ```\ncode\n  ```\nafter').map((block) => block.content)).toEqual(['after']);
  });

  it('trims the words of every kind of line and of link targets', () => {
    const blocks = readBlocks('-   item  \n  paragraph  \n> quoted [[ Ayşe ]]');
    expect(blocks.map((block) => block.content)).toEqual(['item', 'paragraph', 'quoted [[ Ayşe ]]']);
    expect(blocks[2]?.links).toEqual(['Ayşe']);
  });

  it('keeps words apart around an embed and keeps a carriage return out of the words', () => {
    expect(plainText('a![[img.png]]b')).toBe('a b');
    expect(readBlocks('a\r\r\nb').map((block) => block.content)).toEqual(['a', 'b']);
  });

  it('places a note only when it is there, and links it keeping each line ending', () => {
    expect(placeOfNote('x', fingerprint('gone'))).toBeUndefined();
    const markdown = 'Ayşe ile konuştuk.\r\nAnlaştık.\r\n';
    const result = withLinkAppended(markdown, fingerprint('Ayşe ile konuştuk.'), '[[Ayşe]]');
    expect(result).toBe(`Ayşe ile konuştuk. [[Ayşe]]\r\nAnlaştık. ^${blockIdFor(fingerprint('Ayşe ile konuştuk.'))}\r\n`);
    expect(() => withLinkAppended('x', fingerprint('gone'), '[[A]]')).toThrow(/is no longer there/);
  });
});

describe('parent pages', () => {
  it('names the page a section belongs to, and none for a top-level file', async () => {
    const { parentPagePath } = await import('../../../src/hosts/obsidian/pages/notesKeeper');
    expect(parentPagePath('Topics/Ayşe/Fiyat.md')).toBe('Topics/Ayşe.md');
    expect(parentPagePath('Ayşe.md')).toBeUndefined();
  });
});
