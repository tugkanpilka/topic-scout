import { describe, expect, it } from 'vitest';

import { partsOf, withWords } from '../../../src/hosts/obsidian/workspace/sourceLine';

describe('source lines', () => {
  it('splits marks, words and the plugin tail', () => {
    expect(partsOf('  - [ ] Ayşe ile görüş [[Ayşe]] ^ts-a')).toEqual({ head: '  - [ ] ', words: 'Ayşe ile görüş', tail: ' [[Ayşe]] ^ts-a' });
    expect(partsOf('> 東京で [[東京]] 会った')).toEqual({ head: '> ', words: '東京で [[東京]] 会った', tail: '' });
  });

  it('changes only the words', () => {
    expect(withWords('1. Ayşe indirim istedi. [[Ayşe]] ^ts-a', 'Ayşe yüzde 15 indirim istedi.')).toBe(
      '1. Ayşe yüzde 15 indirim istedi. [[Ayşe]] ^ts-a',
    );
  });
});
