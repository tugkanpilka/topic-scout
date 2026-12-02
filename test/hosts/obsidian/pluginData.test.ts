import { describe, expect, it } from 'vitest';

import { pluginDataFile } from '../../../src/hosts/obsidian/pluginData';

describe('pluginDataFile', () => {
  it('keeps both keys when settings and memory are saved at the same moment', async () => {
    const saved: Record<string, unknown>[] = [];
    const file = pluginDataFile(
      async () => ({ settings: { model: 'old' } }),
      async (data) => {
        saved.push(data);
      },
    );

    await Promise.all([file.writeKey('settings', { model: 'new' }), file.writeKey('memory', { declined: ['n1|x'] })]);

    expect(saved.at(-1)).toEqual({ settings: { model: 'new' }, memory: { declined: ['n1|x'] } });
    expect(await file.read()).toEqual({ settings: { model: 'new' }, memory: { declined: ['n1|x'] } });
  });

  it('reads nothing saved yet as an empty object', async () => {
    const file = pluginDataFile(async () => null, async () => undefined);

    expect(await file.read()).toEqual({});
  });
});
