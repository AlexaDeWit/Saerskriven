import {
  assumptionStatusSchema,
  elementIdSchema,
  elementKindSchema,
  mitigationStatusSchema,
  severitySchema,
  threatStatusSchema,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { fileArgumentSchema } from './path-arguments.js';
import { querySchema, responseFormatSchema } from './search.js';
import {
  renderElementSearch,
  searchElements,
  searchElementsArgumentsSchema,
  searchElementsResultSchema,
} from './search-elements.js';
import {
  renderRecordSearch,
  searchRecords,
  searchRecordsArgumentsSchema,
  searchRecordsResultSchema,
} from './search-records.js';
import {
  renderThreatSearch,
  searchThreats,
  searchThreatsArgumentsSchema,
  searchThreatsResultSchema,
} from './search-threats.js';
import type { ModelWorkspace } from './workspace.js';

const findTypes = ['elements', 'threats', 'records'] as const;

type FindType = (typeof findTypes)[number];

export const findArgumentsSchema = fileArgumentSchema.extend({
  type: z.enum(findTypes),
  query: querySchema
    .optional()
    .describe('A substring of ids, names, titles and prose, or any of a list.'),
  id: z.string().optional().describe('records: this exact id.'),
  element: z
    .string()
    .optional()
    .describe(
      'elements: this exact id. threats: those attached to it. records: the assumptions linking it.',
    ),
  elements: z
    .array(elementIdSchema)
    .optional()
    .describe('elements: these ids. threats: those attached to any of them.'),
  threat: z
    .string()
    .optional()
    .describe('records: those linked to this threat, by id or number.'),
  diagram: z
    .string()
    .optional()
    .describe(
      'What this diagram draws; records: those linked to that or to a threat on it.',
    ),
  kind: z
    .enum([...elementKindSchema.options, 'mitigation', 'assumption'])
    .optional()
    .describe('elements: an element kind. records: mitigation or assumption.'),
  status: z
    .enum([
      ...threatStatusSchema.options,
      ...mitigationStatusSchema.options,
      ...assumptionStatusSchema.options,
    ])
    .optional()
    .describe('threats or records: this status.'),
  severity: severitySchema.optional().describe('threats: this severity.'),
  category: z
    .string()
    .optional()
    .describe('threats: this category, such as `STRIDE/tampering`.'),
  tag: z
    .string()
    .optional()
    .describe(
      'elements and threats: those carrying it; threats also on an element that does.',
    ),
  within: elementIdSchema
    .optional()
    .describe(
      'elements: what this trust boundary holds. threats: those on an element it holds.',
    ),
  crosses: elementIdSchema
    .optional()
    .describe('elements: the flows crossing this trust boundary.'),
  touches: elementIdSchema
    .optional()
    .describe('elements: the flows with an end on this element.'),
  unlinked: z
    .boolean()
    .optional()
    .describe('records: `true` keeps those linked to nothing.'),
  response_format: responseFormatSchema
    .default('concise')
    .describe('`concise` rows, 50 a page, or `detailed` records, 20.'),
  offset: z
    .int()
    .nonnegative()
    .optional()
    .describe('The `nextOffset` of the last page.'),
});

export type FindArguments = z.infer<typeof findArgumentsSchema>;

export const findResultSchema = z.object({
  type: z.enum(findTypes),
  elements: searchElementsResultSchema.optional(),
  threats: searchThreatsResultSchema.optional(),
  records: searchRecordsResultSchema.optional(),
});

export type FindResult = z.infer<typeof findResultSchema>;

export const findDescription = [
  'Find the elements, threats or `records` (mitigations and assumptions) of a model, in register order. Filters combine and match ids exactly; `query` matches a substring. Each filter names the types that take it.',
  'In a large model, narrow with `within`, `crosses`, `touches` or `elements`. A changed `revision` between pages means the file changed.',
].join(' ');

const takes: Record<FindType, ReadonlySet<string>> = {
  elements: new Set(searchElementsArgumentsSchema.keyof().options),
  threats: new Set(searchThreatsArgumentsSchema.keyof().options),
  records: new Set(searchRecordsArgumentsSchema.keyof().options),
};

/** The search of `type`, or the lines refusing a filter it does not take. */
export function find(
  workspace: ModelWorkspace,
  args: FindArguments,
): Result.Result<FindResult, readonly string[]> {
  const { type, ...filters } = args;
  const foreign = Object.entries(filters)
    .filter(([name, value]) => value !== undefined && !takes[type].has(name))
    .map(([name]) => `\`${name}\``);
  if (foreign.length > 0) {
    return Result.fail([
      `Finding ${type} takes no ${foreign.join(', ')}. Each filter's description says which types take it.`,
    ]);
  }
  switch (type) {
    case 'elements':
      return read(searchElementsArgumentsSchema, filters, (parsed) =>
        Result.map(searchElements(workspace, parsed), (elements) => ({
          type,
          elements,
        })),
      );
    case 'threats':
      return read(searchThreatsArgumentsSchema, filters, (parsed) =>
        Result.map(searchThreats(workspace, parsed), (threats) => ({
          type,
          threats,
        })),
      );
    case 'records':
    default:
      return read(searchRecordsArgumentsSchema, filters, (parsed) =>
        Result.map(searchRecords(workspace, parsed), (records) => ({
          type,
          records,
        })),
      );
  }
}

function read<Schema extends z.ZodType>(
  schema: Schema,
  filters: unknown,
  run: (
    parsed: z.output<Schema>,
  ) => Result.Result<FindResult, readonly string[]>,
): Result.Result<FindResult, readonly string[]> {
  const parsed = schema.safeParse(filters);
  return parsed.success
    ? run(parsed.data)
    : Result.fail(
        parsed.error.issues.map(
          (issue) => `${issue.path.join('.')}: ${issue.message}`,
        ),
      );
}

/** The matches as the lines their text result carries. */
export function renderFind(result: FindResult): readonly string[] {
  if (result.elements !== undefined) {
    return renderElementSearch(result.elements);
  }
  if (result.threats !== undefined) {
    return renderThreatSearch(result.threats);
  }
  return result.records === undefined ? [] : renderRecordSearch(result.records);
}
