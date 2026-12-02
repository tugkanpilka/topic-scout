import { describe, expect, it } from 'vitest';

import schema from '../../shared/placement-schema.json';
import { closedSchema, strictSchema } from '../../src/llm/schemas';

/** A value deep in a schema, by its path. */
function at(node: unknown, ...path: string[]): unknown {
  return path.reduce((current, key) => (current as Record<string, unknown>)[key], node);
}

const PLACEMENT = ['properties', 'placements', 'items'];

describe('closedSchema', () => {
  it('closes every object of the shared schema and changes nothing else', () => {
    const closed = closedSchema(schema);

    expect(at(closed, 'additionalProperties')).toBe(false);
    expect(at(closed, 'properties', 'new_entries', 'items', 'additionalProperties')).toBe(false);
    expect(at(closed, ...PLACEMENT, 'additionalProperties')).toBe(false);
    expect(at(closed, ...PLACEMENT, 'required')).toEqual(['note', 'entries']);
    expect(schema).not.toHaveProperty('additionalProperties');
  });
});

describe('strictSchema', () => {
  it('requires every field and lets the optional "continues" be null', () => {
    const strict = strictSchema(schema);

    expect(at(strict, ...PLACEMENT, 'required')).toEqual(['note', 'entries', 'continues']);
    expect(at(strict, ...PLACEMENT, 'properties', 'continues', 'type')).toEqual(['string', 'null']);
    expect(at(strict, ...PLACEMENT, 'properties', 'note', 'type')).toBe('string');
  });
});
