import type { DataFile } from './memory/pluginDataMemory';

/**
 * `data.json` through Obsidian's `loadData`/`saveData`, read once and kept in
 * memory. Each write changes one key of that copy at once, then saves the
 * whole copy; saves run one after another, so the last one always holds every
 * key written before it.
 */
class CachedDataFile implements DataFile {
  private cache: Promise<Record<string, unknown>> | undefined;
  private saving: Promise<void> = Promise.resolve();

  constructor(
    private readonly load: () => Promise<unknown>,
    private readonly save: (data: Record<string, unknown>) => Promise<void>,
  ) {}

  async read(): Promise<Record<string, unknown>> {
    return { ...(await this.data()) };
  }

  async writeKey(key: string, value: unknown): Promise<void> {
    const data = await this.data();
    data[key] = value;
    const snapshot = { ...data };
    this.saving = this.saving.then(() => this.save(snapshot));
    await this.saving;
  }

  private data(): Promise<Record<string, unknown>> {
    this.cache ??= this.load().then(asRecord);
    return this.cache;
  }
}

export function pluginDataFile(
  load: () => Promise<unknown>,
  save: (data: Record<string, unknown>) => Promise<void>,
): DataFile {
  return new CachedDataFile(load, save);
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? { ...(value as Record<string, unknown>) } : {};
}
