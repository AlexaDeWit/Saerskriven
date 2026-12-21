import {
  divergenceLines,
  divergenceSchema,
  hasDiverged,
  renderDivergences,
} from '@saerskriven/formats';
import { Result } from 'effect';
import { z } from 'zod';
import { fileArgumentSchema } from './path-arguments.js';
import {
  readNamed,
  readingSchema,
  renderReading,
  reportedReading,
} from './reading.js';
import {
  budgetedPage,
  listOffsetSchema,
  readOnLines,
  searchCountsSchema,
} from './search.js';
import type { ModelWorkspace } from './workspace.js';

export const validateArgumentsSchema = fileArgumentSchema.extend({
  offset: listOffsetSchema('Divergences'),
});

export type ValidateArguments = z.infer<typeof validateArgumentsSchema>;

export const validateResultSchema = readingSchema.extend({
  diverged: z.boolean(),
  divergences: z.array(divergenceSchema),
  counts: searchCountsSchema.describe(
    'Where `divergences` stands in the whole list: how many there are, and the offset to read on from where it stopped at the size limit.',
  ),
});

export type ValidateResult = z.infer<typeof validateResultSchema>;

/** Whether the file reads and what it lost on the way, or why it did not read. */
export function validate(
  workspace: ModelWorkspace,
  args: ValidateArguments,
): Result.Result<ValidateResult, readonly string[]> {
  return Result.map(readNamed(workspace, args.file), (reading) =>
    budgetedPage(
      reading.divergences,
      args.offset,
      Number.POSITIVE_INFINITY,
      (page) => ({
        ...reportedReading(reading),
        diverged: hasDiverged(reading.divergences),
        divergences: [...page.rows],
        counts: page.counts,
      }),
      renderValidation,
    ),
  );
}

/** The check as the lines its text result carries. */
export function renderValidation(result: ValidateResult): readonly string[] {
  return [
    ...renderReading(result),
    `reads: yes, as ${result.format}`,
    'divergences:',
    ...(result.counts.matched === result.counts.returned
      ? [renderDivergences(result.divergences)]
      : divergenceLines(result.divergences)),
    ...readOnLines(
      result.counts,
      'divergences',
      `Use \`offset\` ${String(result.counts.nextOffset)} for the rest.`,
    ),
  ];
}
