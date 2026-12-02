import { describe, expect, it } from 'vitest';

import { WorkspaceError } from '../../../src/app/errors';
import { blockIdFor } from '../../../src/hosts/obsidian/workspace/blockIds';
import { fingerprint } from '../../../src/core/fingerprint';
import {
  lineOfNote,
  plainText,
  readBlocks,
  toNotes,
  withLinkAppended,
} from '../../../src/hosts/obsidian/workspace/paragraphs';

const noTopics = (): undefined => undefined;

describe('readBlocks', () => {
  it('skips front matter, keeps line numbers counted from 0', () => {
    const blocks = readBlocks('---\ntitle: x\n---\nHello');
    expect(blocks).toEqual([{ line: 3, kind: 'paragraph', content: 'Hello', links: [], end: 3 }]);
  });

  it('reads a file whose first line is a rule but never closes as text', () => {
    expect(readBlocks('---\nHello').map((block) => block.content)).toEqual(['Hello']);
  });

  it('skips fenced code with backticks and tildes', () => {
    const markdown = 'a\n```js\nconst x = 1;\n```\nb\n~~~\n- not a note\n~~~\nc';
    expect(readBlocks(markdown).map((block) => block.content)).toEqual(['a', 'b', 'c']);
  });

  it('keeps a fence open until a fence of the same kind closes it', () => {
    const markdown = '````\n```\ninside\n````\nafter';
    expect(readBlocks(markdown).map((block) => block.content)).toEqual(['after']);
  });

  it('gives each block the nearest heading above it, without #s', () => {
    const blocks = readBlocks('before\n# Toplantı #\nfirst\n## İş planı\nsecond');
    expect(blocks.map((block) => [block.content, block.heading])).toEqual([
      ['before', undefined],
      ['first', 'Toplantı'],
      ['second', 'İş planı'],
    ]);
  });

  it('skips blank lines and horizontal rules', () => {
    expect(readBlocks('a\n\n   \n---\n***\n- - -\n___\nb').map((block) => block.line)).toEqual([0, 7]);
  });

  it('reads tasks with any marker and indentation', () => {
    const blocks = readBlocks('- [ ] buy milk\n  * [x] done\n\t+ [X] also done');
    expect(blocks.map((block) => [block.kind, block.content])).toEqual([
      ['task', 'buy milk'],
      ['task', 'done'],
      ['task', 'also done'],
    ]);
  });

  it('reads bulleted and numbered list items', () => {
    const blocks = readBlocks('- one\n* two\n+ three\n1. four\n12) five\n    - nested');
    expect(blocks.every((block) => block.kind === 'list item')).toBe(true);
    expect(blocks.map((block) => block.content)).toEqual(['one', 'two', 'three', 'four', 'five', 'nested']);
  });

  it('drops quote marks and callout markers from paragraphs', () => {
    const blocks = readBlocks('> quoted\n> > nested\n> [!note] Title\n> - item in quote\n>');
    expect(blocks.map((block) => [block.kind, block.content])).toEqual([
      ['paragraph', 'quoted'],
      ['paragraph', 'nested'],
      ['paragraph', 'Title'],
      ['list item', 'item in quote'],
    ]);
  });

  it('does not read a #tag line as a heading', () => {
    expect(readBlocks('#tag only')[0]).toMatchObject({ kind: 'paragraph', content: '#tag only' });
  });

  it('collects wikilink targets without sections or labels, embeds left out', () => {
    const [block] = readBlocks('See [[Ayşe]], [[Proje|the project]] and [[Notes#Week 1]] ![[photo.png]] [[#here]]');
    expect(block?.links).toEqual(['Ayşe', 'Proje', 'Notes']);
  });

  it('handles Windows line endings', () => {
    expect(readBlocks('a\r\n- b\r\n')).toEqual([
      { line: 0, kind: 'paragraph', content: 'a', links: [], end: 0 },
      { line: 1, kind: 'list item', content: 'b', links: [], end: 1 },
    ]);
  });

  it('ends a paragraph written over several lines on its last line; list items end on their own', () => {
    const blocks = readBlocks('one\ntwo\nthree\n\nfour\n- item\n- next');
    expect(blocks.map((block) => [block.content, block.end])).toEqual([
      ['one', 2],
      ['two', 2],
      ['three', 2],
      ['four', 4],
      ['item', 5],
      ['next', 6],
    ]);
  });
});

describe('plainText', () => {
  it('drops the run of links at the end of the line', () => {
    expect(plainText('Met Ayşe about pricing  [[Ayşe]] [[Pricing]]')).toBe('Met Ayşe about pricing');
  });

  it('turns links inside the text into their label or target', () => {
    expect(plainText('Talked to [[People/Ayşe|Ayşe]] about [[Pricing#Plans]] today')).toBe(
      'Talked to Ayşe about Pricing today',
    );
  });

  it('drops an embed from the words, even at the end', () => {
    expect(plainText('Diagram ![[chart.png]]')).toBe('Diagram');
  });

  it('collapses white space', () => {
    expect(plainText('  a \t  b  ')).toBe('a b');
  });

  it('is empty for a line of links only', () => {
    expect(plainText('[[Ayşe]] [[Pricing]]')).toBe('');
  });

  it('keeps Japanese and Arabic words as they are', () => {
    expect(plainText('東京で会議 [[東京]]')).toBe('東京で会議');
    expect(plainText('اجتماع مع [[أحمد|أحمد]] غدا')).toBe('اجتماع مع أحمد غدا');
  });
});

describe('toNotes', () => {
  it('builds notes with fingerprint ids, plain text, kind and heading', () => {
    const [placed] = toNotes(readBlocks('# Plan\n- [ ] Call [[Ayşe]] about İstanbul [[Ayşe]]'), noTopics);
    expect(placed).toEqual({
      line: 1,
      note: {
        id: fingerprint('Call Ayşe about İstanbul'),
        text: 'Call Ayşe about İstanbul',
        kind: 'task',
        heading: 'Plan',
        topicIds: [],
      },
    });
  });

  it('numbers repeated words #2, #3 in reading order', () => {
    const ids = toNotes(readBlocks('same\nother\nsame [[A]]\nsame'), noTopics).map((placed) => placed.note.id);
    const base = fingerprint('same');
    expect(ids).toEqual([base, fingerprint('other'), `${base}#2`, `${base}#3`]);
  });

  it('maps links to topic ids, dropping non-topics and duplicates', () => {
    const topicOf = (link: string): string | undefined => (link === 'Daily' ? undefined : `Topics/${link}.md`);
    const [placed] = toNotes(readBlocks('[[Ayşe]] met [[Daily]] at [[ışık]] [[Ayşe]]'), topicOf);
    expect(placed?.note.topicIds).toEqual(['Topics/Ayşe.md', 'Topics/ışık.md']);
  });

  it('skips blocks with no words left', () => {
    expect(toNotes(readBlocks('[[Ayşe]]\n- [ ]\n![[image.png]]\nwords'), noTopics)).toHaveLength(1);
  });

  it('gives Turkish İ and ı different ids', () => {
    const [first, second] = toNotes(readBlocks('İş\nış'), noTopics);
    expect(first?.note.id).not.toBe(second?.note.id);
  });
});

describe('lineOfNote', () => {
  const markdown = '---\na: 1\n---\n# Gün\nアイデア\n- اجتماع';

  it('finds the line the note is on', () => {
    expect(lineOfNote(markdown, fingerprint('アイデア'))).toBe(4);
    expect(lineOfNote(markdown, fingerprint('اجتماع'))).toBe(5);
  });

  it('is undefined when the words changed', () => {
    expect(lineOfNote(markdown, fingerprint('something else'))).toBeUndefined();
  });

  it('finds a note again after a link was appended to it', () => {
    const id = fingerprint('アイデア');
    expect(lineOfNote(withLinkAppended(markdown, id, '[[Fikir]]'), id)).toBe(4);
  });
});

describe('withLinkAppended', () => {
  it('appends the link and a block id after trimming trailing spaces', () => {
    const markdown = 'first\n\nMet Ayşe   \n\nlast';
    const id = blockIdFor(fingerprint('Met Ayşe'));
    expect(withLinkAppended(markdown, fingerprint('Met Ayşe'), '[[Ayşe]]')).toBe(`first\n\nMet Ayşe [[Ayşe]] ^${id}   \n\nlast`);
  });

  it('puts the block id on the last line of a paragraph written over several lines', () => {
    const markdown = 'Ayşe ile konuştuk.\nAnlaştık.';
    const id = blockIdFor(fingerprint('Ayşe ile konuştuk.'));
    expect(withLinkAppended(markdown, fingerprint('Ayşe ile konuştuk.'), '[[Ayşe]]')).toBe(`Ayşe ile konuştuk. [[Ayşe]]\nAnlaştık. ^${id}`);
  });

  it('puts the link before a block id the line already has', () => {
    const markdown = 'Met Ayşe [[Acme]] ^ts-old';
    expect(withLinkAppended(markdown, fingerprint('Met Ayşe'), '[[Ayşe]]')).toBe('Met Ayşe [[Acme]] [[Ayşe]] ^ts-old');
  });

  it('appends to the second copy when asked for #2', () => {
    const markdown = 'same\nsame';
    const noteId = `${fingerprint('same')}#2`;
    expect(withLinkAppended(markdown, noteId, '[[X]]')).toBe(`same\nsame [[X]] ^${blockIdFor(noteId)}`);
  });

  it('keeps a Windows line ending', () => {
    expect(withLinkAppended('a \r\n\r\nb', fingerprint('a'), '[[A]]')).toBe(`a [[A]] ^${blockIdFor(fingerprint('a'))} \r\n\r\nb`);
  });

  it('keeps the note id when a link and block id are added', () => {
    const linked = withLinkAppended('Met Ayşe', fingerprint('Met Ayşe'), '[[Ayşe]]');
    expect(plainText(linked)).toBe('Met Ayşe');
  });

  it('throws a stale WorkspaceError when the note is gone', () => {
    const call = (): string => withLinkAppended('nothing here', fingerprint('gone'), '[[X]]');
    expect(call).toThrow(WorkspaceError);
    try {
      call();
    } catch (error) {
      expect((error as WorkspaceError).kind).toBe('stale');
    }
  });
});
