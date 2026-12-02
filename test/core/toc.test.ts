import { describe, expect, it } from 'vitest';

import { TableOfContents } from '../../src/core/toc';
import { topic } from './fixtures';

describe('TableOfContents', () => {
  const toc = new TableOfContents([
    topic('b', 'Beta', { parentId: 'a' }),
    topic('a', 'Alpha', { formerNames: ['Alfa', 'A'] }),
    topic('c', 'Gamma', { parentId: 'missing', description: '  ' }),
    topic('d', 'Delta', { parentId: 'b' }),
    topic('e', 'Epsilon', { parentId: 'a' }),
  ]);

  it('aliases topics in tree order, siblings as given, orphans at the top', () => {
    expect(toc.aliases().map((alias) => toc.topicId(alias))).toEqual(['a', 'b', 'd', 'e', 'c']);
  });

  it('looks aliases up both ways', () => {
    expect(toc.aliasOf('d')).toBe('t3');
    expect(toc.topic('t3')?.name).toBe('Delta');
    expect(toc.topicId('t99')).toBeUndefined();
    expect(toc.aliasOf('zzz')).toBeUndefined();
  });

  it('knows a shown parent only', () => {
    expect(toc.parentAlias('t3')).toBe('t2');
    expect(toc.parentAlias('t1')).toBeUndefined();
    expect(toc.parentAlias('t5')).toBeUndefined();
    expect(toc.parentAlias('t99')).toBeUndefined();
  });

  it('gives former names as a copy', () => {
    toc.formerNames('t1').push('x');
    expect(toc.formerNames('t1')).toEqual(['Alfa', 'A']);
    expect(toc.formerNames('t99')).toEqual([]);
  });

  it('renders the indented outline', () => {
    expect(toc.render()).toBe(
      [
        '- [t1] Alpha (also called: Alfa, A) — Alpha description',
        '  - [t2] Beta — Beta description',
        '    - [t3] Delta — Delta description',
        '  - [t4] Epsilon — Epsilon description',
        '- [t5] Gamma',
      ].join('\n'),
    );
  });

  it('says so when the wiki is empty', () => {
    expect(new TableOfContents([]).render()).toBe('(empty: the wiki has no entries yet)');
  });

  it('never loops on a parent cycle', () => {
    const looped = new TableOfContents([topic('x', 'X', { parentId: 'y' }), topic('y', 'Y', { parentId: 'x' })]);
    expect(looped.aliases()).toEqual([]);
  });
});
