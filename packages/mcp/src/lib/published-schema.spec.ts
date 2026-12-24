import { geometryLimits } from '@saerskriven/model';
import { z } from 'zod';
import { compacted, published } from './published-schema.js';

const point = z.object({
  x: z.number().min(-geometryLimits.bound).max(geometryLimits.bound),
  y: z.number().min(-geometryLimits.bound).max(geometryLimits.bound),
});

const schema = z.object({
  first: z.object({ at: point, tags: z.array(z.string()).describe('Tags.') }),
  second: z.object({
    at: point,
    tags: z.array(z.string()).describe('Tags.'),
    width: z.number().min(geometryLimits.leastExtent).max(10),
  }),
});

const listed = (): Record<string, unknown> =>
  published(schema)['~standard'].jsonSchema.input({
    target: 'draft-2020-12',
  });

describe('a schema as tools/list advertises it', () => {
  it('leaves out the dialect, the geometry bounds and a description said before', () => {
    const text = JSON.stringify(listed());
    expect(text).not.toContain('$schema');
    expect(text).not.toContain(String(geometryLimits.bound));
    expect(text.split('"Tags."')).toHaveLength(2);
  });

  it('keeps every other bound and every first description', () => {
    expect(listed()).toMatchObject({
      properties: {
        first: { properties: { tags: { description: 'Tags.' } } },
        second: { properties: { width: { minimum: 1, maximum: 10 } } },
      },
    });
  });

  it('leaves out the bound every whole number has', () => {
    expect(
      compacted({
        type: 'integer',
        minimum: 0,
        maximum: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ type: 'integer', minimum: 0 });
  });

  it('keeps a property named description, which is a field and not prose', () => {
    expect(
      compacted({
        properties: {
          one: { description: 'Text.' },
          description: { type: 'string', description: 'Text.' },
        },
      }),
    ).toEqual({
      properties: {
        one: { description: 'Text.' },
        description: { type: 'string' },
      },
    });
  });

  it('leaves a literal value as it is, whatever keys it holds', () => {
    const literal = { description: 'Text.', maximum: geometryLimits.bound };
    expect(
      compacted({
        description: 'Text.',
        properties: { one: { default: literal, description: 'Text.' } },
      }),
    ).toEqual({
      description: 'Text.',
      properties: { one: { default: literal } },
    });
  });

  it('still refuses a coordinate past the bound it no longer lists', async () => {
    const outcome = await published(schema)['~standard'].validate({
      first: { at: { x: geometryLimits.bound + 1, y: 0 }, tags: [] },
      second: { at: { x: 0, y: 0 }, tags: [], width: 5 },
    });
    expect(outcome.issues?.map((issue) => issue.path)).toEqual([
      ['first', 'at', 'x'],
    ]);
  });
});
