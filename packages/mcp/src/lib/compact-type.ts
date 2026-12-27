type JsonSchema = Readonly<Record<string, unknown>>;

/**
 * A JSON Schema written as a TypeScript-like type on one line, which tells an
 * agent the same as the schema in a fraction of its bytes. The fields of an
 * object that share a type are written together, `x, y: number`, a constant
 * comes first, and a bound follows its type in a comment, except the shortest
 * length of a text, which every id has and no sensible text falls short of.
 * Descriptions are left out: {@link fieldNotes} lists them.
 */
export function compactType(schema: JsonSchema): string {
  if ('const' in schema) {
    return literal(schema['const']);
  }
  if (Array.isArray(schema['enum'])) {
    return schema['enum'].map(literal).join('|');
  }
  const options = schema['anyOf'] ?? schema['oneOf'];
  if (Array.isArray(options)) {
    return options.filter(isSchema).map(compactType).join('|');
  }
  switch (schema['type']) {
    case 'array':
      return arrayType(schema);
    case 'object':
      return `{${fieldTexts(schema).join(', ')}}`;
    case 'integer':
    case 'number':
      return `number${bounds(schema['minimum'], schema['maximum'])}`;
    case 'string':
      return `string${bounds(undefined, schema['maxLength'])}`;
    default:
      return typeof schema['type'] === 'string' ? schema['type'] : 'unknown';
  }
}

/**
 * The described fields of a JSON Schema, at any depth, as one sentence each
 * that opens with the field's name.
 */
export function fieldNotes(schema: JsonSchema): readonly string[] {
  return Object.entries(propertiesOf(schema)).flatMap(([name, field]) => [
    ...(typeof field['description'] === 'string'
      ? [`\`${name}\`: ${field['description']}`]
      : []),
    ...nested(field).flatMap(fieldNotes),
  ]);
}

/** The fields an object schema declares, by name. */
export function propertiesOf(
  schema: JsonSchema,
): Readonly<Record<string, JsonSchema>> {
  const properties = schema['properties'];
  return isSchema(properties)
    ? Object.fromEntries(
        Object.entries(properties).filter(
          (entry): entry is [string, JsonSchema] => isSchema(entry[1]),
        ),
      )
    : {};
}

function nested(field: JsonSchema): readonly JsonSchema[] {
  const options = field['anyOf'] ?? field['oneOf'];
  return [
    field,
    ...(Array.isArray(options) ? options.filter(isSchema) : []),
    ...(isSchema(field['items']) ? [field['items']] : []),
  ];
}

function arrayType(schema: JsonSchema): string {
  const items = isSchema(schema['items']) ? schema['items'] : {};
  const type = compactType(items);
  const union = ['enum', 'anyOf', 'oneOf'].some((key) => key in items);
  const grouped = union || type.endsWith('*/') ? `(${type})` : type;
  return `${grouped}[]${bounds(schema['minItems'], schema['maxItems'])}`;
}

function fieldTexts(schema: JsonSchema): readonly string[] {
  const required = Array.isArray(schema['required']) ? schema['required'] : [];
  const fields = Object.entries(propertiesOf(schema));
  const byType = new Map<string, string[]>();
  for (const [name, field] of [
    ...fields.filter(([, one]) => 'const' in one),
    ...fields.filter(([, one]) => !('const' in one)),
  ]) {
    const type = compactType(field);
    byType.set(type, [
      ...(byType.get(type) ?? []),
      required.includes(name) ? name : `${name}?`,
    ]);
  }
  return [...byType].map(([type, names]) => `${names.join(', ')}: ${type}`);
}

function literal(value: unknown): string {
  return typeof value === 'string' ? `'${value}'` : JSON.stringify(value);
}

function bounds(min: unknown, max: unknown): string {
  const said = [
    ...(typeof min === 'number' ? [`min ${String(min)}`] : []),
    ...(typeof max === 'number' ? [`max ${String(max)}`] : []),
  ];
  return said.length === 0 ? '' : ` /* ${said.join(', ')} */`;
}

function isSchema(value: unknown): value is JsonSchema {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
