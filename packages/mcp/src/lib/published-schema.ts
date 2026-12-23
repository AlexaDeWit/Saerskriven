import type { StandardSchemaWithJSON } from '@modelcontextprotocol/server';
import { geometryLimits } from '@saerskriven/model';

type JsonSchema = Record<string, unknown>;

const literalKeys = new Set(['const', 'default', 'enum', 'examples']);

/**
 * A tool schema as `tools/list` advertises it, every word of which a host
 * may put in an agent's context: validation is the schema's own, unchanged,
 * and the JSON Schema leaves out what restates something said before it.
 * `$schema` goes, since 2020-12 is the protocol's default dialect. A
 * coordinate's or size's bound at the model's `geometryLimits` goes, since
 * no drawing reaches it and a call past it is still refused, naming it, and
 * so does the largest safe integer, which bounds every whole number. A
 * `description` that repeats one earlier in the same schema word for word
 * goes, so a field shared by many ops is described once.
 */
export function published<Input, Output>(
  schema: StandardSchemaWithJSON<Input, Output>,
): StandardSchemaWithJSON<Input, Output> {
  const standard = schema['~standard'];
  return {
    '~standard': {
      ...standard,
      jsonSchema: {
        input: (options) => compacted(standard.jsonSchema.input(options)),
        output: (options) => compacted(standard.jsonSchema.output(options)),
      },
    },
  };
}

/** A JSON Schema with {@link published}'s restatements left out. */
export function compacted(schema: JsonSchema): JsonSchema {
  return compactedObject(
    Object.fromEntries(
      Object.entries(schema).filter(([key]) => key !== '$schema'),
    ),
    new Set<string>(),
  );
}

function compactedObject(node: object, described: Set<string>): JsonSchema {
  const entries: [string, unknown][] = [];
  for (const [key, value] of Object.entries(node)) {
    if (literalKeys.has(key)) {
      entries.push([key, value]);
    } else if (key === 'description' && typeof value === 'string') {
      if (described.has(value)) continue;
      described.add(value);
      entries.push([key, value]);
    } else if (!isUnreachedBound(key, value)) {
      entries.push([key, compactedValue(value, described)]);
    }
  }
  return Object.fromEntries(entries);
}

function compactedValue(value: unknown, described: Set<string>): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => compactedValue(item, described));
  }
  return typeof value === 'object' && value !== null
    ? compactedObject(value, described)
    : value;
}

function isUnreachedBound(key: string, value: unknown): boolean {
  return (
    (key === 'minimum' && value === -geometryLimits.bound) ||
    (key === 'maximum' &&
      (value === geometryLimits.bound || value === Number.MAX_SAFE_INTEGER))
  );
}
