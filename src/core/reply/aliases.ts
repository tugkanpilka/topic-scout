/** The alias a note gets in the prompt and the reply: `n1` for the first. */
export function noteAlias(index: number): string {
  return `n${index + 1}`;
}

// Python's `\b` and `\d` are Unicode-aware; these lookarounds match them.
const NOTE_ALIAS = /(?<![\p{L}\p{N}_])n\p{Nd}+(?![\p{L}\p{N}_])/u;
const ENTRY_ALIAS = /^(?:t\p{Nd}+|new\p{Nd}+)$/u;
const BRACKETS = /^[[\]]+|[[\]]+$/g;

/**
 * A reply value as plain text, trimmed of spaces and the square brackets the
 * model sometimes copies from the prompt. Empty for anything missing.
 */
export function clean(value: unknown): string {
  const text = value ? String(value) : '';
  return text.trim().replace(BRACKETS, '').trim();
}

/** The note id even when the model echoes the whole line ("[n3] (task) …"). */
export function readNoteAlias(value: unknown): string {
  const match = NOTE_ALIAS.exec(value ? String(value) : '');
  return match ? match[0] : clean(value);
}

/** An entry id or ref, even when the model echoes "[t4] Title". */
export function readEntryAlias(value: unknown): string {
  const text = clean(value);
  const first = (text.split(/\s+/)[0] ?? '').replace(BRACKETS, '');
  return ENTRY_ALIAS.test(first) ? first : text;
}

/** A plain JSON object, the only shape a reply item can have. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The objects of a reply list. A missing list reads as empty; an item that
 * is not an object (a stray string) is left out and listed in `dropped`.
 */
export function readItems(value: unknown, what: string, dropped: string[]): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  const items = value.filter(isRecord);
  if (items.length < value.length) dropped.push(`${value.length - items.length} ${what} item(s): not an object`);
  return items;
}
