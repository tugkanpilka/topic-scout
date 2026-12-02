/**
 * The shared reply schema, reshaped for services with stricter rules. The
 * schema itself (`shared/placement-schema.json`) is never edited: it is the
 * Backend's.
 */

type Schema = Record<string, unknown>;

function isSchema(value: unknown): value is Schema {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Applies `change` to the schema and to every schema nested in it. */
function everyNode(schema: Schema, change: (node: Schema) => Schema): Schema {
  const nested = Object.entries(schema).map(([key, value]) => [key, nestedNode(value, change)]);
  return change(Object.fromEntries(nested) as Schema);
}

function nestedNode(value: unknown, change: (node: Schema) => Schema): unknown {
  if (Array.isArray(value)) return value.map((item) => nestedNode(item, change));
  return isSchema(value) ? everyNode(value, change) : value;
}

function isObjectNode(node: Schema): boolean {
  return node['type'] === 'object' && isSchema(node['properties']);
}

/** Every object closed to extra fields: Anthropic's structured outputs require it. */
export function closedSchema(schema: Schema): Schema {
  return everyNode(schema, (node) => (isObjectNode(node) ? { ...node, additionalProperties: false } : node));
}

/**
 * OpenAI's strict mode: every object closed and every field required. A field
 * the schema leaves optional ("continues") may be null instead, which the
 * reply check already reads as "not given".
 */
export function strictSchema(schema: Schema): Schema {
  return everyNode(closedSchema(schema), (node) => (isObjectNode(node) ? allRequired(node) : node));
}

function allRequired(node: Schema): Schema {
  const properties = node['properties'] as Schema;
  const required = new Set(Array.isArray(node['required']) ? (node['required'] as string[]) : []);
  const fields = Object.entries(properties).map(([name, field]) => [name, required.has(name) ? field : nullable(field)]);
  return { ...node, properties: Object.fromEntries(fields), required: Object.keys(properties) };
}

function nullable(field: unknown): unknown {
  return isSchema(field) && typeof field['type'] === 'string' ? { ...field, type: [field['type'], 'null'] } : field;
}
