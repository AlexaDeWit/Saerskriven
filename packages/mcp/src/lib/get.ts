import { quotedForTerminal } from '@saerskriven/formats';
import { Result } from 'effect';
import { z } from 'zod';
import {
  getElement,
  getElementArgumentsSchema,
  getElementResultSchema,
  renderElementRecord,
} from './get-element.js';
import {
  getThreat,
  getThreatResultSchema,
  renderThreatRecord,
} from './get-threat.js';
import { fileArgumentSchema } from './path-arguments.js';
import { readNamed } from './reading.js';
import {
  renderRecordSearch,
  searchRecords,
  searchRecordsResultSchema,
} from './search-records.js';
import type { ModelWorkspace } from './workspace.js';

const getKinds = ['element', 'threat', 'mitigation', 'assumption'] as const;

type GetKind = (typeof getKinds)[number];

export const getArgumentsSchema = fileArgumentSchema.extend({
  ref: z
    .string()
    .min(1)
    .describe(
      "The record's id, an element's exact name, or a threat's number as digits.",
    ),
  record: z
    .enum(getKinds)
    .optional()
    .describe(
      'What `ref` names, where an id is held by records of more than one kind.',
    ),
  diagram: getElementArgumentsSchema.shape.diagram,
  depth: getElementArgumentsSchema.shape.depth,
  offset: getElementArgumentsSchema.shape.offset,
});

export type GetArguments = z.infer<typeof getArgumentsSchema>;

export const getResultSchema = z.object({
  record: z.enum(getKinds),
  element: getElementResultSchema.optional(),
  threat: getThreatResultSchema.optional(),
  records: searchRecordsResultSchema
    .optional()
    .describe('A mitigation or an assumption, in full.'),
});

export type GetResult = z.infer<typeof getResultSchema>;

export const getDescription = [
  'Read one record in full with what surrounds it, by id (an element also by exact name, a threat by number).',
  'An element comes with the trust boundaries holding it, the flows touching it with their far ends and the boundaries they cross, and its threats and assumptions as rows.',
  'A threat comes with its flags, its elements as rows, and its mitigations and assumptions. A flag marks where a threat and its records disagree, for you to act on; it never changes a status.',
].join(' ');

/** The record `ref` names, read with the reader for its kind. */
export function get(
  workspace: ModelWorkspace,
  args: GetArguments,
): Result.Result<GetResult, readonly string[]> {
  return Result.flatMap(readNamed(workspace, args.file), (reading) => {
    const { model } = reading;
    const held: readonly GetKind[] = [
      ...(model.elements.some(({ id }) => id === args.ref)
        ? (['element'] as const)
        : []),
      ...(model.threats.some(({ id }) => id === args.ref)
        ? (['threat'] as const)
        : []),
      ...(model.mitigations.some(({ id }) => id === args.ref)
        ? (['mitigation'] as const)
        : []),
      ...(model.assumptions.some(({ id }) => id === args.ref)
        ? (['assumption'] as const)
        : []),
    ];
    const named: readonly GetKind[] =
      held.length > 0
        ? held
        : [
            ...(model.elements.some(({ name }) => name === args.ref)
              ? (['element'] as const)
              : []),
            ...(model.threats.some(({ number }) => String(number) === args.ref)
              ? (['threat'] as const)
              : []),
          ];
    const chosen =
      args.record === undefined
        ? named
        : named.filter((kind) => kind === args.record);
    const [kind] = chosen;
    if (kind === undefined) {
      return Result.fail([
        `The model holds no ${args.record ?? 'record'} ${quotedForTerminal(args.ref)}. saer_find lists ids.`,
      ]);
    }
    if (chosen.length > 1) {
      return Result.fail([
        `${quotedForTerminal(args.ref)} names a ${chosen.join(' and a ')}. Pass \`record\` to say which.`,
      ]);
    }
    const neighbourhood = (['diagram', 'depth', 'offset'] as const).filter(
      (name) => args[name] !== undefined,
    );
    if (kind !== 'element' && neighbourhood.length > 0) {
      return Result.fail([
        `A ${kind} read takes no ${neighbourhood.map((name) => `\`${name}\``).join(', ')}, which shape an element's neighbourhood.`,
      ]);
    }
    return read(workspace, args, kind);
  });
}

function read(
  workspace: ModelWorkspace,
  args: GetArguments,
  kind: GetKind,
): Result.Result<GetResult, readonly string[]> {
  switch (kind) {
    case 'element':
      return Result.map(
        getElement(workspace, {
          file: args.file,
          element: args.ref,
          diagram: args.diagram,
          depth: args.depth,
          offset: args.offset,
        }),
        (element) => ({ record: kind, element }),
      );
    case 'threat':
      return Result.map(
        getThreat(workspace, { file: args.file, ref: args.ref }),
        (threat) => ({ record: kind, threat }),
      );
    case 'mitigation':
    case 'assumption':
    default:
      return Result.map(
        searchRecords(workspace, {
          file: args.file,
          kind,
          id: args.ref,
          response_format: 'detailed',
        }),
        (records) => ({ record: kind, records }),
      );
  }
}

/** The record as the lines its text result carries. */
export function renderGet(result: GetResult): readonly string[] {
  if (result.element !== undefined) {
    return renderElementRecord(result.element);
  }
  if (result.threat !== undefined) {
    return renderThreatRecord(result.threat);
  }
  return result.records === undefined ? [] : renderRecordSearch(result.records);
}
