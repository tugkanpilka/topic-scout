import { describe, expect, it } from 'vitest';

import { stringsFor } from '../../../src/hosts/obsidian/i18n';
import { statusLook } from '../../../src/hosts/obsidian/status';

describe('statusLook', () => {
  const strings = stringsFor('en');

  it('is empty while idle', () => {
    expect(statusLook(strings, 0)).toEqual({ text: '' });
  });

  it('shows the run while one is going, even after an error', () => {
    expect(statusLook(strings, 1, 'Broken.')).toEqual({ text: 'Topic Scout …' });
  });

  it('shows the warning with its sentence once idle', () => {
    expect(statusLook(strings, 0, 'Broken.')).toEqual({ text: 'Topic Scout ⚠', title: 'Broken.' });
  });
});
