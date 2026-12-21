import type { StandardSchemaWithJSON } from '@modelcontextprotocol/server';
import { geometryLimits } from '@saerskriven/model';

type JsonSchema = Record<string, unknown>;

/**
 * A tool schema as `tools/list` advertises it, every word of which a host
 * may put in an agent's context: validation is the schema's own, unchanged,
 * and the JSON Schema leaves out what restates something said before it.
 * `$schema` goes, since 2020-12 is the protocol's default dialect. A
 * coordinate's or size's bound at the model's `geometryLimits` goes, since
 * no drawing reaches it and a call past it is still refused, naming it. A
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
  const described = new Set<string>();
  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key]) => key !== '$schema')
      .map(([key, value]) => [key, compactedNode(value, described)]),
  );
}

function compactedNode(node: unknown, described: Set<string>): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => compactedNode(item, described));
  }
  if (typeof node !== 'object' || node === null) {
    return node;
  }
  const entries: [string, unknown][] = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'description' && typeof value === 'string') {
      if (described.has(value)) continue;
      described.add(value);
      entries.push([key, value]);
    } else if (isGeometryBound(key, value)) {
      continue;
    } else {
      entries.push([key, compactedNode(value, described)]);
    }
  }
  return Object.fromEntries(entries);
}

function isGeometryBound(key: string, value: unknown): boolean {
  return (
    (key === 'minimum' && value === -geometryLimits.bound) ||
    (key === 'maximum' && value === geometryLimits.bound)
  );
}
