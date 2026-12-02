import { describe, expect, it } from 'vitest';

import { splitByPolicy } from '../../src/core/autoLink';
import type { Suggestion } from '../../src/core/model';

const existing: Suggestion = { noteId: 'a', target: { kind: 'existing', topicId: 'Topics/Ayşe.md', name: 'Ayşe' } };
const fresh: Suggestion = { noteId: 'b', target: { kind: 'new', name: 'Kyoto', description: 'City' } };

describe('splitByPolicy', () => {
  it('writes links to existing pages and still asks before opening a new one', () => {
    expect(splitByPolicy([existing, fresh], { autoLink: true, autoCreatePages: false })).toEqual({
      write: [existing],
      show: [fresh],
    });
  });

  it('writes both when new pages are allowed too', () => {
    expect(splitByPolicy([existing, fresh], { autoLink: true, autoCreatePages: true }).write).toEqual([existing, fresh]);
  });

  it('shows everything when linking on its own is off, whatever the page setting says', () => {
    expect(splitByPolicy([existing, fresh], { autoLink: false, autoCreatePages: true })).toEqual({
      write: [],
      show: [existing, fresh],
    });
  });
});
