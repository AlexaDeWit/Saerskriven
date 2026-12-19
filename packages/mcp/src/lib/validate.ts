import {
  divergenceLines,
  divergenceSchema,
  hasDiverged,
  renderDivergences,
} from '@saerskriven/formats';
import { Result } from 'effect';
import { z } from 'zod';
import { divergenceOutputSchema } from './divergence-output.js';
import { defaultedFileSentence, fileArgumentSchema } from './path-arguments.js';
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

/** {@link validateResultSchema} as the tool advertises it. */
export const validateOutputSchema = validateResultSchema.extend({
  divergences: z.array(divergenceOutputSchema),
});

export type ValidateResult = z.infer<typeof validateResultSchema>;

export const validateDescription = [
  'Check whether one file reads as a Saerskriven threat model, and report every place the file and the model do not correspond exactly. The file name is never consulted: the content decides which format claims it, so a model saved under any extension reads.',
  'Call this on a file you did not write, before you work from it, and after an edit by another tool to confirm the file still reads. Use saer_inspect where you also want what the model holds, since this tool reports only whether the file reads and what it lost on the way.',
  defaultedFileSentence,
  '`offset` reads on through a list of divergences too long for one result.',
  'A file no format claims, or one a format claims and refuses, comes back as an error result: it names the formats that were tried, or the path inside the document of every issue the schema raised, down to the field. A file that reads is not a file that corresponds exactly, so read the divergences of a successful result too. This tool never writes.',
].join(' ');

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
