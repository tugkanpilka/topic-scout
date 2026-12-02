import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PLUGIN_NAME } from '../../../src/hosts/obsidian/i18n';

describe('PLUGIN_NAME', () => {
  it('is the name in manifest.json, so a rename touches both', () => {
    const manifest = JSON.parse(readFileSync(join(__dirname, '../../../manifest.json'), 'utf8')) as { name: string };
    expect(PLUGIN_NAME).toBe(manifest.name);
  });
});
