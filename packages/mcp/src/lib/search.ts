import { quotedForTerminal } from '@saerskriven/formats';
import { diagramsNamed, type Model } from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { readBudget, rowsWithinBudget } from './budget.js';
import { fileArgumentSchema } from './path-arguments.js';

export const responseFormatSchema = z.enum(['concise', 'detailed']);

export type ResponseFormat = z.infer<typeof responseFormatSchema>;

export const searchArgumentsSchema = fileArgumentSchema.extend({
  query: z
    .string()
    .optional()
    .describe(
      'Case-insensitive substring of the fields this tool searches. Omit to match every record kept by the other filters.',
    ),
  response_format: responseFormatSchema
    .default('concise')
    .describe(
      '`concise` returns identifying fields, at most 50 matches. `detailed` returns whole records, at most 20. Either stops sooner where its text would pass 16 KB. Filter before requesting details.',
    ),
  offset: z
    .int()
    .nonnegative()
    .optional()
    .describe(
      'Matches to skip, default 0. Use `nextOffset` for the next page. Compare page revisions: a changed file can skip or repeat matches.',
    ),
});

export type SearchPage = Pick<
  z.infer<typeof searchArgumentsSchema>,
  'response_format' | 'offset'
>;

export const searchLimits = { concise: 50, detailed: 20 } as const;

/** Pagination counts. `nextOffset` exists only when matches remain. */
export const searchCountsSchema = z.object({
  matched: z.int().nonnegative(),
  offset: z.int().nonnegative(),
  returned: z.int().nonnegative(),
  truncated: z.boolean(),
  nextOffset: z.int().positive().optional(),
});

export type SearchCounts = z.infer<typeof searchCountsSchema>;

export type LimitedRows<Row> = {
  readonly rows: readonly Row[];
  readonly counts: SearchCounts;
};

/** Slice a page without changing match order. */
export function limitedRows<Row>(
  matched: readonly Row[],
  page: SearchPage,
): LimitedRows<Row> {
  return pageOf(matched, page.offset ?? 0, searchLimits[page.response_format]);
}

/**
 * The page of `matched` from `offset`: at most `limit` rows, and only as many
 * as the result `answerOf` builds from them carries within `budget`, the read
 * budget unless a caller shares it out, as `render` writes its text. A page cut short by the budget carries the
 * offset its next page starts at, as one cut by its row count does.
 */
export function budgetedPage<Row, Answer>(
  matched: readonly Row[],
  offset: number | undefined,
  limit: number,
  answerOf: (page: LimitedRows<Row>) => Answer,
  render: (answer: Answer) => readonly string[],
  budget: number = readBudget,
): Answer {
  const from = offset ?? 0;
  const most = Math.max(0, Math.min(limit, matched.length - from));
  const rows = rowsWithinBudget(
    most,
    (size) => render(answerOf(pageOf(matched, from, size))),
    budget,
  );
  return answerOf(pageOf(matched, from, rows));
}

function pageOf<Row>(
  matched: readonly Row[],
  offset: number,
  size: number,
): LimitedRows<Row> {
  const rows = matched.slice(offset, offset + size);
  const end = offset + size;
  const truncated = matched.length > end;
  return {
    rows,
    counts: {
      matched: matched.length,
      offset,
      returned: rows.length,
      truncated,
      ...(truncated ? { nextOffset: end } : {}),
    },
  };
}

/**
 * The `offset` argument of a list that stops at the read budget: how many of
 * its entries to skip.
 */
export function listOffsetSchema(entries: string) {
  return z
    .int()
    .nonnegative()
    .optional()
    .describe(
      `${entries} to skip, default 0. A list that would pass 16 KB of text stops early and carries \`nextOffset\`, the offset to read on from.`,
    );
}

/**
 * The line saying how much of a list a result holds: where it stopped at the
 * read budget, with how to read on, or where it started from an offset. None
 * where the result holds the whole list.
 */
export function readOnLines(
  counts: SearchCounts,
  list: string,
  readOn: string,
): readonly string[] {
  const held = `${list}: ${String(counts.returned)} of ${String(counts.matched)}, from offset ${String(counts.offset)}.`;
  if (counts.nextOffset !== undefined) {
    return [`${held} ${readOn}`];
  }
  return counts.offset === 0 ? [] : [held];
}

/** Include the next offset and narrowing filters for truncated pages. */
export function renderCounts(
  counts: SearchCounts,
  format: ResponseFormat,
  narrowing: readonly string[],
): readonly string[] {
  const matches =
    counts.offset === 0 && counts.nextOffset === undefined
      ? `matches: ${String(counts.matched)}`
      : `matches: ${String(counts.matched)}, returned: ${String(counts.returned)}, offset: ${String(counts.offset)}`;
  return counts.nextOffset === undefined
    ? [matches]
    : [
        matches,
        `Truncated. Use \`offset\` ${String(counts.nextOffset)} for the next page. Narrow it with ${narrowing.join(', ')}${format === 'detailed' ? ', or ask for the concise form' : ''}.`,
      ];
}

/**
 * The lines refusing a diagram name that is no diagram's id or title, and
 * pointing to the tool that lists them.
 */
export function noDiagramNamed(name: string): readonly string[] {
  return [
    `The model holds no diagram named ${quotedForTerminal(name)}.`,
    'Call saer_inspect for the id and the title of every diagram it holds.',
  ];
}

/**
 * The diagrams a `diagram` argument names by id or exact title, every
 * diagram where it names none, or the lines refusing a name no diagram
 * carries.
 */
export function diagramsOf(
  model: Model,
  named: string | undefined,
): Result.Result<Model['diagrams'], readonly string[]> {
  if (named === undefined) {
    return Result.succeed(model.diagrams);
  }
  const selected = diagramsNamed(model.diagrams, named);
  return selected.length > 0
    ? Result.succeed(selected)
    : Result.fail(noDiagramNamed(named));
}

/**
 * Whether the query occurs in any of the texts, compared without case. An
 * absent query matches every record.
 */
export function matchesQuery(
  query: string | undefined,
  texts: readonly string[],
): boolean {
  if (query === undefined) {
    return true;
  }
  const wanted = query.toLowerCase();
  return texts.some((text) => text.toLowerCase().includes(wanted));
}
