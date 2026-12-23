import {
  divergenceLines,
  divergenceSchema,
  formatNameSchema,
  hasDiverged,
  importFormatSchema,
  readOrImport,
  renderDivergences,
  type Divergence,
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
import {
  namedModel,
  readFileWith,
  renderWorkspaceFailure,
  resultPath,
  type ModelWorkspace,
} from './workspace.js';

export const validateArgumentsSchema = fileArgumentSchema.extend({
  offset: listOffsetSchema('Divergences'),
});

export type ValidateArguments = z.infer<typeof validateArgumentsSchema>;

export const validateResultSchema = readingSchema.extend({
  format: z.enum([...formatNameSchema.options, ...importFormatSchema.options]),
  diverged: z.boolean(),
  divergences: z.array(divergenceSchema),
  counts: searchCountsSchema.describe(
    'Where `divergences` stands in the whole list: how many there are, and the offset to read on from where it stopped at the size limit.',
  ),
});

export type ValidateResult = z.infer<typeof validateResultSchema>;

type Checked = Pick<
  ValidateResult,
  'file' | 'format' | 'savesAsVersion' | 'revision'
> & { readonly divergences: readonly Divergence[] };

/**
 * Whether the file reads and what it lost on the way, or why it did not read.
 * An OTM or TM-BOM file, which only `saer_new` `import` converts, answers with
 * what that import reports, one entry each.
 */
export function validate(
  workspace: ModelWorkspace,
  args: ValidateArguments,
): Result.Result<ValidateResult, readonly string[]> {
  return Result.map(checked(workspace, args.file), (reading) =>
    budgetedPage(
      reading.divergences,
      args.offset,
      Number.POSITIVE_INFINITY,
      (page) => ({
        ...reading,
        diverged: hasDiverged(reading.divergences),
        divergences: [...page.rows],
        counts: page.counts,
      }),
      renderValidation,
    ),
  );
}

function checked(
  workspace: ModelWorkspace,
  file: string | undefined,
): Result.Result<Checked, readonly string[]> {
  const named = namedModel(workspace, file);
  return Result.orElse(
    Result.map(readNamed(workspace, file), (reading): Checked => ({
      ...reportedReading(reading),
      divergences: reading.divergences,
    })),
    (refusal) =>
      named === undefined
        ? Result.fail(refusal)
        : Result.mapBoth(
            readFileWith(named.workspace, named.file, readOrImport),
            {
              onFailure: renderWorkspaceFailure,
              onSuccess: ({ path, revision, read }): Checked => ({
                file: resultPath(workspace, path),
                format: read.format,
                revision,
                divergences: read.divergences,
              }),
            },
          ),
  );
}

/** The check as the lines its text result carries. */
export function renderValidation(result: ValidateResult): readonly string[] {
  return [
    ...renderReading(result),
    importFormatSchema.safeParse(result.format).success
      ? `reads: only through saer_new \`import\`, as ${result.format}`
      : `reads: yes, as ${result.format}`,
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
