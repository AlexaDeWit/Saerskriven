import { z } from 'zod';
import { compactType, fieldNotes } from './compact-type.js';

const typeOf = (schema: z.ZodType): string =>
  compactType(z.toJSONSchema(schema, { io: 'input' }));

describe('a schema as a compact type', () => {
  it('writes a constant first and the fields sharing a type together, each with its own mark where it is optional', () => {
    expect(
      typeOf(
        z.object({
          x: z.number(),
          y: z.number(),
          name: z.string().optional(),
          op: z.literal('move'),
          id: z.string(),
        }),
      ),
    ).toBe("{op: 'move', x, y: number, name?, id: string}");
  });

  it('writes a union of values, and of shapes, and an array of either in parentheses', () => {
    expect(
      typeOf(
        z.object({
          side: z.enum(['left', 'right']),
          sides: z.array(z.enum(['left', 'right'])),
          end: z.union([z.literal('auto'), z.object({ at: z.number() })]),
        }),
      ),
    ).toBe(
      "{side: 'left'|'right', sides: ('left'|'right')[], end: 'auto'|{at: number}}",
    );
  });

  it('says the bounds a value has to keep to', () => {
    expect(
      typeOf(
        z.object({
          width: z.number().min(1),
          label: z.string().max(200),
          points: z.array(z.boolean()).min(2),
          ids: z.array(z.string().min(2)),
          share: z.number().min(0).max(1),
        }),
      ),
    ).toBe(
      '{width: number /* min 1 */, label: string /* max 200 */, points: boolean[] /* min 2 */, ids: (string /* min 2 */)[], share: number /* min 0, max 1 */}',
    );
  });

  it('says what it cannot name as unknown', () => {
    expect(typeOf(z.object({ any: z.unknown() }))).toBe('{any: unknown}');
  });
});

describe('the notes on the fields of a schema', () => {
  it('names each described field, those of a nested shape included', () => {
    expect(
      fieldNotes(
        z.toJSONSchema(
          z.object({
            plain: z.string(),
            size: z
              .object({ width: z.number().describe('In pixels.') })
              .describe('How large.'),
            rows: z.array(z.object({ at: z.number().describe('Where.') })),
          }),
        ),
      ),
    ).toEqual(['`size`: How large.', '`width`: In pixels.', '`at`: Where.']);
  });
});
