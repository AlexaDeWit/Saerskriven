import {
  assumptionStatusSchema,
  mitigationStatusSchema,
  recordsLinkedTo,
  type Model,
  type RecordReference,
  type ThreatId,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { defaultedFileSentence } from './path-arguments.js';
import {
  readNamed,
  readingSchema,
  renderReading,
  reportedReading,
  type ModelReading,
} from './reading.js';
import {
  linkedToNothing,
  recordRow,
  recordRowSchema,
  renderRecord,
  type KindedRecord,
} from './record-rows.js';
import {
  budgetedPage,
  matchesQuery,
  renderCounts,
  responseFormatSchema,
  searchArgumentsSchema,
  searchCountsSchema,
  searchLimits,
} from './search.js';
import { threatNamed } from './threat-rows.js';
import type { ModelWorkspace } from './workspace.js';

const recordKinds = [
  'mitigation',
  'assumption',
] as const satisfies readonly RecordReference['kind'][];

export const searchRecordsArgumentsSchema = searchArgumentsSchema.extend({
  kind: z
    .enum(recordKinds)
    .optional()
    .describe(
      'Keep only records of this kind. Left out, mitigations and assumptions are both matched.',
    ),
  id: z
    .string()
    .optional()
    .describe(
      'Keep only the records carrying this exact id. A mitigation and an assumption can share an id, so pass `kind` as well to keep one of them. An id no record carries matches nothing rather than being refused.',
    ),
  status: z
    .enum([
      ...mitigationStatusSchema.options,
      ...assumptionStatusSchema.options,
    ])
    .optional()
    .describe(
      'Keep only records in this status. A mitigation is `proposed`, `implemented` or `verified`, and an assumption `unconfirmed`, `valid` or `invalidated`, so a status keeps records of its own kind alone.',
    ),
  threat: z
    .string()
    .optional()
    .describe(
      'Keep only the records linked to this threat, named by its id or its number as digits, an id tried first. A threat the model does not hold is refused.',
    ),
  element: z
    .string()
    .optional()
    .describe(
      'Keep only the assumptions linking this element id. A mitigation links no element, so it matches nothing. An id no element carries matches nothing rather than being refused.',
    ),
  unlinked: z
    .boolean()
    .optional()
    .describe(
      '`true` keeps only the records linked to nothing: a mitigation linking no threat, or an assumption linking no threat and no element that does not apply to the model. `false` keeps only the records linked to something. Left out, both are matched.',
    ),
});

export type SearchRecordsArguments = z.infer<
  typeof searchRecordsArgumentsSchema
>;

export const searchRecordsResultSchema = readingSchema.extend({
  counts: searchCountsSchema,
  response_format: responseFormatSchema,
  records: z.array(recordRowSchema),
});

export type SearchRecordsResult = z.infer<typeof searchRecordsResultSchema>;

export const searchRecordsDescription = [
  'Find mitigations and assumptions, including unlinked records. Returns kind, id, status, linked threat ids, the element ids of an assumption, mitigation title or assumption prose, model applicability and derived `unlinked`.',
  defaultedFileSentence,
  'Order: mitigations, then assumptions, each in register order. An assumption linked to the model is not unlinked. Removing the last link through an edit deletes the record.',
  'Use record ids for edits, saer_get_threat for one threat and its records, or saer_inspect for model-wide assumptions.',
  'Filters combine: `kind`, `id`, `status`, `threat`, `element` and `unlinked`. `query` searches record titles and prose.',
  '`concise` omits mitigation prose and counts links in `linkCount`. `detailed` adds the prose and the links. Read-only.',
].join(' ');

/** Apply all filters together, including unlinked records. */
export function searchRecords(
  workspace: ModelWorkspace,
  args: SearchRecordsArguments,
): Result.Result<SearchRecordsResult, readonly string[]> {
  return Result.flatMap(readNamed(workspace, args.file), (reading) =>
    Result.map(candidatesFor(reading.model, args.threat), (candidates) =>
      found(reading, candidates, args),
    ),
  );
}

/** The matching records as the lines its text result carries. */
export function renderRecordSearch(
  result: SearchRecordsResult,
): readonly string[] {
  return [
    ...renderReading(result),
    ...renderCounts(result.counts, result.response_format, narrowing),
    'records:',
    ...result.records.flatMap(renderRecord),
  ];
}

const narrowing = [
  '`kind`',
  '`id`',
  '`status`',
  '`threat`',
  '`element`',
  '`unlinked`',
  '`query`',
];

function candidatesFor(
  model: Model,
  threat: string | undefined,
): Result.Result<readonly KindedRecord[], readonly string[]> {
  return threat === undefined
    ? Result.succeed(kinded(model.mitigations, model.assumptions))
    : Result.map(threatNamed(model, threat), ({ id }) => linkedTo(model, id));
}

function linkedTo(model: Model, threat: ThreatId): readonly KindedRecord[] {
  return kinded(
    recordsLinkedTo(model.mitigations, threat),
    recordsLinkedTo(model.assumptions, threat),
  );
}

function kinded(
  mitigations: Model['mitigations'],
  assumptions: Model['assumptions'],
): readonly KindedRecord[] {
  return [
    ...mitigations.map((mitigation): KindedRecord => ({
      kind: 'mitigation',
      ...mitigation,
    })),
    ...assumptions.map((assumption): KindedRecord => ({
      kind: 'assumption',
      ...assumption,
    })),
  ];
}

function found(
  reading: ModelReading,
  candidates: readonly KindedRecord[],
  args: SearchRecordsArguments,
): SearchRecordsResult {
  return budgetedPage(
    candidates.filter((record) => keeps(record, args)),
    args.offset,
    searchLimits[args.response_format],
    (page) => ({
      ...reportedReading(reading),
      counts: page.counts,
      response_format: args.response_format,
      records: page.rows.map((record) =>
        recordRow(record, args.response_format),
      ),
    }),
    renderRecordSearch,
  );
}

function keeps(record: KindedRecord, args: SearchRecordsArguments): boolean {
  return (
    (args.kind === undefined || record.kind === args.kind) &&
    (args.id === undefined || record.id === args.id) &&
    (args.status === undefined || record.status === args.status) &&
    (args.element === undefined ||
      (record.kind === 'assumption' &&
        record.elements.some((element) => element === args.element))) &&
    (args.unlinked === undefined ||
      linkedToNothing(record) === args.unlinked) &&
    matchesQuery(args.query, [
      record.kind === 'mitigation' ? record.title : '',
      record.prose,
    ])
  );
}
