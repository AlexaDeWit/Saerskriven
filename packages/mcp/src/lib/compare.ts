import { escapedForTerminal, quotedForTerminal } from '@saerskriven/formats';
import {
  compareModels,
  comparedFieldNames,
  comparedRegisters,
  threatCategorySchema,
  type ComparedField,
  type ModelComparison,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { pathReach } from './path-arguments.js';
import { readNamed, type ModelReading } from './reading.js';
import {
  budgetedPage,
  listOffsetSchema,
  readOnLines,
  searchCountsSchema,
} from './search.js';
import { categoryName } from './threat-rows.js';
import type { ModelWorkspace } from './workspace.js';

export const compareArgumentsSchema = z.object({
  file: z
    .string()
    .optional()
    .describe(
      `Path to the first model file. ${pathReach} Omit to use the default model.`,
    ),
  other: z.string().describe(`Path to the second model file. ${pathReach}`),
  offset: listOffsetSchema('Records that differ'),
});

export type CompareArguments = z.infer<typeof compareArgumentsSchema>;

const fieldDifferenceSchema = z.object({
  field: z.enum(comparedFieldNames),
  inFile: z
    .unknown()
    .optional()
    .describe(
      "The field's value in `file`, absent where that record does not record it.",
    ),
  inOther: z
    .unknown()
    .optional()
    .describe(
      "The field's value in `other`, absent where that record does not record it.",
    ),
});

export const compareResultSchema = z.object({
  file: z.string(),
  other: z.string(),
  shared: z
    .number()
    .describe(
      'How many elements, threats, mitigations and assumptions both files hold under one id.',
    ),
  differ: z.boolean(),
  differences: z.array(
    z.object({
      register: z.enum(comparedRegisters),
      id: z.string(),
      fields: z.array(fieldDifferenceSchema),
    }),
  ),
  counts: searchCountsSchema.describe(
    'Where `differences` stands among every record that differs: how many there are, and the offset to read on from where the list stopped at the size limit.',
  ),
});

export type CompareResult = z.infer<typeof compareResultSchema>;

/** The two files' readings, compared, or why one did not read. */
export function compare(
  workspace: ModelWorkspace,
  args: CompareArguments,
): Result.Result<CompareResult, readonly string[]> {
  return Result.flatMap(saerskrivenYaml(workspace, args.file), (first) =>
    Result.map(saerskrivenYaml(workspace, args.other), (second) => {
      const comparison = compareModels(first.model, second.model);
      return budgetedPage(
        comparison.differences,
        args.offset,
        Number.POSITIVE_INFINITY,
        (page) => ({
          file: first.file,
          other: second.file,
          shared: comparison.shared,
          differ: comparison.differences.length > 0,
          differences: page.rows.map((difference) => ({
            register: difference.register,
            id: difference.id,
            fields: difference.fields.map(({ field, ...held }) => {
              const [inFile, inOther] = namedValues(
                field,
                held.first,
                held.second,
              );
              return { field, inFile, inOther };
            }),
          })),
          counts: page.counts,
        }),
        renderComparison,
      );
    }),
  );
}

function saerskrivenYaml(
  workspace: ModelWorkspace,
  file: string | undefined,
): Result.Result<ModelReading, readonly string[]> {
  return Result.flatMap(readNamed(workspace, file), (reading) =>
    reading.format === 'saerskriven-yaml'
      ? Result.succeed(reading)
      : Result.fail([
          `${escapedForTerminal(reading.file)} reads as ${reading.format}, and only Saerskriven YAML files are compared. Convert it first.`,
        ]),
  );
}

/** The comparison as the lines its text result carries. */
export function renderComparison(result: CompareResult): readonly string[] {
  const [, ...differences] = comparisonLines(result.file, result.other, {
    shared: result.shared,
    differences: result.differences.map((difference) => ({
      ...difference,
      fields: difference.fields.map(({ field, inFile, inOther }) => ({
        field,
        first: inFile,
        second: inOther,
      })),
    })),
  });
  return [
    summaryLine(result.shared, result.counts.matched),
    ...differences,
    ...readOnLines(
      result.counts,
      'records that differ',
      `Use \`offset\` ${String(result.counts.nextOffset)} for the rest.`,
    ),
  ];
}

/**
 * A comparison as lines: one saying how many records the two files share
 * and how many of them differ, then each record that differs, with each field
 * and its value in each file under the name `first` and `second` give them.
 */
export function comparisonLines(
  first: string,
  second: string,
  comparison: ModelComparison,
): string[] {
  const named = [escapedForTerminal(first), escapedForTerminal(second)];
  return [
    summaryLine(comparison.shared, comparison.differences.length),
    ...comparison.differences.flatMap((difference) => [
      `${difference.register} ${quotedForTerminal(difference.id)}`,
      ...difference.fields.flatMap(
        ({ field, first: inFirst, second: inSecond }) => [
          `  ${field}`,
          ...namedValues(field, inFirst, inSecond).map(
            (value, at) => `    ${named[at] ?? ''}: ${valueText(value)}`,
          ),
        ],
      ),
    ]),
  ];
}

function summaryLine(shared: number, differing: number): string {
  if (shared === 0) {
    return 'The two files hold no record under the same id, so there is nothing to compare.';
  }
  const records = `${String(shared)} record${shared === 1 ? '' : 's'}`;
  return differing === 0
    ? `The two files share ${records}, and agree on each.`
    : `The two files share ${records}, and ${String(differing)} of them differ.`;
}

/**
 * The two values of a field as every other result writes them, a category by
 * its name. A custom methodology can share its name with a known one, and two
 * categories that would read the same stay as the models hold them.
 */
function namedValues(
  field: ComparedField,
  first: unknown,
  second: unknown,
): readonly [unknown, unknown] {
  if (field !== 'category') {
    return [first, second];
  }
  const one = threatCategorySchema.safeParse(first);
  const other = threatCategorySchema.safeParse(second);
  if (!one.success || !other.success) {
    return [first, second];
  }
  const names = [categoryName(one.data), categoryName(other.data)] as const;
  return names[0] === names[1] ? [first, second] : names;
}

function valueText(value: unknown): string {
  return value === undefined
    ? 'not recorded'
    : escapedForTerminal(JSON.stringify(value));
}
