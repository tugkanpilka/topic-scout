import type { Memory } from '../../../app/ports';
import type { MemorySnapshot } from '../../../core/model';

/**
 * The plugin's `data.json`, shared by the settings and the memory, each under
 * its own key (`settings`, `memory`). Each writer writes only its own key, so
 * two saves at the same moment can never undo each other.
 */
export interface DataFile {
  read(): Promise<Record<string, unknown>>;
  writeKey(key: string, value: unknown): Promise<void>;
}

/** `Memory` in the plugin's data, under `memory`. Anything malformed reads as empty. */
export class PluginDataMemory implements Memory {
  constructor(private readonly file: DataFile) {}

  async load(): Promise<MemorySnapshot> {
    const data = await this.file.read();
    return snapshotOf(data['memory']);
  }

  /** Writes only the `memory` key: the settings beside it stay as they are. */
  async save(snapshot: MemorySnapshot): Promise<void> {
    const memory: MemorySnapshot = { declined: [...snapshot.declined], accepted: [...snapshot.accepted] };
    await this.file.writeKey('memory', memory);
  }
}

/**
 * A hand-edited or older `data.json` must never stop the plugin: what is not
 * a list of strings is dropped, and the rest is kept.
 */
function snapshotOf(value: unknown): MemorySnapshot {
  const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return { declined: stringsOf(record['declined']), accepted: stringsOf(record['accepted']) };
}

function stringsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}
