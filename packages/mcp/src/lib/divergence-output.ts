import { divergenceSchema } from '@saerskriven/formats';
import { z } from 'zod';

/**
 * A divergence as a tool's output schema advertises it. The detail is one
 * of a hundred codes, each with facts of its own, and spelling every one
 * out would put the same 14 KB into the schema of every tool that reports
 * divergences. A host is told the code and that the facts follow it, and
 * the result's text words each detail in full.
 */
export const divergenceOutputSchema = divergenceSchema.extend({
  detail: z
    .looseObject({ code: z.string() })
    .describe(
      "What diverged: its `code`, and the facts that code carries beside it. The result's text words it as a sentence.",
    ),
});

/**
 * The lines of a write's report, as its result carries them. The code is a
 * plain string, as {@link divergenceOutputSchema} has it.
 */
export const divergenceKindsSchema = z
  .array(z.object({ code: z.string(), count: z.int(), text: z.string() }))
  .describe(
    'What the write changed or dropped, one entry per kind with its `count`. An entry with a count of 1 names its record.',
  );
