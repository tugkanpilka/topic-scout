import { describe, expect, it } from 'vitest';

import type { DataFile } from '../../../src/hosts/obsidian/memory/pluginDataMemory';
import { PluginDataMemory } from '../../../src/hosts/obsidian/memory/pluginDataMemory';

/** A data file in memory that records what was written. */
function fakeFile(initial: Record<string, unknown>): DataFile & { data: Record<string, unknown> } {
  const file = {
    data: initial,
    read: async () => file.data,
    writeKey: async (key: string, value: unknown) => {
      file.data = { ...file.data, [key]: value };
    },
  };
  return file;
}

describe('PluginDataMemory', () => {
  it('loads the memory key', async () => {
    const file = fakeFile({ memory: { declined: ['n1|ayşe'], accepted: ['n2|東京'] } });
    expect(await new PluginDataMemory(file).load()).toEqual({ declined: ['n1|ayşe'], accepted: ['n2|東京'] });
  });

  it('reads missing or malformed memory as empty', async () => {
    expect(await new PluginDataMemory(fakeFile({})).load()).toEqual({ declined: [], accepted: [] });
    expect(await new PluginDataMemory(fakeFile({ memory: 'junk' })).load()).toEqual({ declined: [], accepted: [] });
  });

  it('keeps only string entries', async () => {
    const file = fakeFile({ memory: { declined: ['a', 1, null], accepted: 'b' } });
    expect(await new PluginDataMemory(file).load()).toEqual({ declined: ['a'], accepted: [] });
  });

  it('saves under memory and keeps the settings written since', async () => {
    const file = fakeFile({ settings: { model: 'old' } });
    const memory = new PluginDataMemory(file);
    file.data = { settings: { model: 'new' }, memory: { declined: [], accepted: [] } };
    await memory.save({ declined: ['n1|x'], accepted: [] });
    expect(file.data).toEqual({ settings: { model: 'new' }, memory: { declined: ['n1|x'], accepted: [] } });
  });
});
