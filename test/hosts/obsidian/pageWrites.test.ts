import { describe, expect, it } from 'vitest';

import { PageWrites } from '../../../src/hosts/obsidian/pages/pageWrites';
import { editedQuotes, quotedLine } from '../../../src/hosts/obsidian/pages/quotedLine';

describe('PageWrites', () => {
  it('tells the plugin own write from the person edit, and how recent the edit is', () => {
    const writes = new PageWrites();
    writes.markOwn('Topics/Ayşe.md', 'written');
    writes.personEdited('Topics/Ayşe.md', 1000);

    expect(writes.isOwn('Topics/Ayşe.md', 'written')).toBe(true);
    expect(writes.isOwn('Topics/Ayşe.md', 'changed by hand')).toBe(false);
    expect(writes.editedWithin('Topics/Ayşe.md', 4000, 3000)).toBe(true);
    expect(writes.editedWithin('Topics/Ayşe.md', 4000, 9000)).toBe(false);
    expect(writes.editedWithin('Topics/Acme.md', 4000, 3000)).toBe(false);
  });
});

describe('editedQuotes', () => {
  const keyOf = (words: string) => (words === 'Ayşe indirim istedi.' ? 'aaa' : 'bbb');

  it('finds only the quotes whose words no longer match their key', () => {
    const part = [
      quotedLine('1 Ara', 'Ayşe indirim istedi.', '2026-12-01#^ts-a', 'aaa'),
      quotedLine('1 Ara', 'Ayşe büyük indirim istedi.', '2026-12-01#^ts-a', 'aaa'),
      'my own line',
    ].join('\n');

    expect(editedQuotes(part, keyOf)).toEqual([{ target: '2026-12-01#^ts-a', key: 'aaa', words: 'Ayşe büyük indirim istedi.' }]);
  });
});
