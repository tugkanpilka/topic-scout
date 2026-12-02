import { describe, expect, it } from 'vitest';

import { fingerprint } from '../../../src/core/fingerprint';
import { changeNoteLine } from '../../../src/hosts/obsidian/workspace/openFiles';
import { fakeApp } from '../../fakes/obsidian';
import type { TFile } from '../../fakes/obsidian';

const NOTE = '2026-12-02.md';
const upper = (line: string): string => line.toUpperCase();

describe('openFiles', () => {
  it('changes the line on disk when the file is closed', async () => {
    const app = fakeApp();
    const file = app.vault.seed(NOTE, 'first\nAyşe aradı.\nlast');
    await changeNoteLine(app as never, file as never, fingerprint('Ayşe aradı.'), upper);
    expect(app.vault.contents.get(NOTE)).toBe('first\nAYŞE ARADI.\nlast');
  });

  it('changes the line in the open editor, never with a disk write', async () => {
    const app = fakeApp();
    const file = app.vault.seed(NOTE, 'first\nAyşe aradı.');
    app.openEditor(NOTE); // process() would throw: the editor path is the one taken
    await changeNoteLine(app as never, file as never, fingerprint('Ayşe aradı.'), upper);
    expect(app.vault.contents.get(NOTE)).toBe('first\nAYŞE ARADI.');
  });

  it('writes to disk when the file is open only in reading view', async () => {
    const app = fakeApp();
    const file = app.vault.seed(NOTE, 'Ayşe aradı.');
    const editor = app.openEditor(NOTE, 'preview');
    editor.replaceRange = () => {
      throw new Error('the hidden editor of a reading view must not be written');
    };
    await changeNoteLine(app as never, file as never, fingerprint('Ayşe aradı.'), upper);
    expect(app.vault.contents.get(NOTE)).toBe('AYŞE ARADI.');
  });

  it('leaves a file alone, open or closed, when the line is gone', async () => {
    for (const open of [false, true]) {
      const app = fakeApp();
      const file: TFile = app.vault.seed(NOTE, 'first\nsecond');
      if (open) app.openEditor(NOTE);
      await changeNoteLine(app as never, file as never, fingerprint('gone'), upper);
      expect(app.vault.contents.get(NOTE)).toBe('first\nsecond');
    }
  });

});
