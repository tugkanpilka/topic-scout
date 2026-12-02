import { describe, expect, it } from 'vitest';

import { LlmError, WorkspaceError } from '../../../src/app/errors';
import type { TopicRef } from '../../../src/core/model';
import { errorKindOf, newPageLabel, placeOf, stringsFor } from '../../../src/hosts/obsidian/i18n';

describe('stringsFor', () => {
  it('speaks Turkish for every Turkish locale and English for the rest', () => {
    expect(stringsFor('tr').notThis).toBe('Bu değil');
    expect(stringsFor('tr-TR').topicFolder).toBe('Konular');
    expect(stringsFor('en-gb').notThis).toBe('Not This');
    expect(stringsFor('de').topicFolder).toBe('Topics');
  });

  it('never bends a name with a Turkish suffix', () => {
    const tr = stringsFor('tr');
    expect(tr.maybe + tr.linkTo('Ayşe')).toBe('Belki: Ayşe sayfasına bağla');
    expect(tr.newPageIn('Konular')).toBe('Konular içinde yeni sayfa');
  });

  it('says it in English', () => {
    const en = stringsFor('en');
    expect(en.maybe + en.linkTo('Ayşe')).toBe('Maybe: Link to Ayşe');
    expect(en.newPageIn('Topics')).toBe('New page in Topics');
  });
});

describe('placeOf and newPageLabel', () => {
  const ayse: TopicRef = { kind: 'existing', topicId: 'Topics/Ayşe.md', name: 'Ayşe' };
  const pricing: TopicRef = { kind: 'new', name: 'Pricing', description: 'd', parent: ayse };
  const discount: TopicRef = { kind: 'new', name: 'Discount', description: 'd', parent: pricing };

  it('puts a new page in the topic folder, under its parents', () => {
    expect(placeOf(undefined, 'Topics')).toBe('Topics');
    expect(placeOf(ayse, 'Topics')).toBe('Topics/Ayşe');
    expect(placeOf(pricing, 'Topics')).toBe('Topics/Ayşe/Pricing');
    expect(newPageLabel(stringsFor('en'), discount, 'Topics')).toBe('New page in Topics/Ayşe/Pricing');
  });

  it('has no new-page label for a page that exists', () => {
    expect(newPageLabel(stringsFor('en'), ayse, 'Topics')).toBeUndefined();
  });
});

describe('errorKindOf', () => {
  it('reads the kind of the two port errors and calls the rest unknown', () => {
    expect(errorKindOf(new LlmError('auth', 'x'))).toBe('auth');
    expect(errorKindOf(new WorkspaceError('stale', 'x'))).toBe('stale');
    expect(errorKindOf(new Error('x'))).toBe('unknown');
  });

  it('has a sentence for every kind in both languages', () => {
    for (const locale of ['en', 'tr']) {
      expect(Object.values(stringsFor(locale).errors).every((sentence) => sentence.length > 0)).toBe(true);
    }
  });
});
