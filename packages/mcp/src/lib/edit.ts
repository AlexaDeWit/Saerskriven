import {
  divergenceKinds,
  divergenceLines,
  divergenceReportSchema,
  divergenceSchema,
  featuresLostByEdit,
  groupsAny,
  quotedForTerminal,
  retainedSource,
  unreadByThisVersion,
  writeThrough,
  writtenSaerskrivenYamlVersion,
  type DetectedRead,
  type Divergence,
  type DivergenceReport,
} from '@saerskriven/formats';
import {
  recordReferenceSchema,
  threatSchema,
  type Model,
  type RecordReference,
  type Threat,
} from '@saerskriven/model';
import { Result, pipe } from 'effect';
import { z } from 'zod';
import { divergenceOutputSchema } from './divergence-output.js';
import {
  advertisedChangeSchema,
  changeSteps,
  describedOp,
  readChanges,
} from './change.js';
import {
  changedDrawings,
  changedDrawingSchema,
  type ChangedDrawing,
} from './changed-drawings.js';
import {
  applySteps,
  mergeReportSchema,
  modelEditSchema,
  renderRefusedEdit,
  type EditStep,
  type MergeReport,
} from './edits.js';
import { besideAsYaml } from './import.js';
import { savedVersion } from './reading.js';
import { threatHeadingLine } from './threat-rows.js';
import {
  movedToVersion3Lines,
  namedFile,
  renderWriteFailure,
  renderWriteReport,
  replacedFile,
  revisionArgumentSchema,
  serialized,
  unchangedSince,
  WriteFailure,
  writeReportSchema,
} from './write.js';
import {
  readModelFile,
  renderWorkspaceFailure,
  resultPath,
  type ModelWorkspace,
  type ReadModelFile,
} from './workspace.js';

export const editArgumentsSchema = revisionArgumentSchema.extend({
  edits: z
    .array(modelEditSchema)
    .min(1)
    .describe(
      'The edits to apply, in order. The batch is all or nothing: the first edit the model refuses stops it and nothing is written.',
    ),
  dropUndeclared: z
    .boolean()
    .default(false)
    .describe(
      'Whether to write a file holding what this version of saer cannot read, a key the wire schema does not declare or an accent value the model has no key for, dropping it. Left false, such a file is refused and nothing is written.',
    ),
  report: divergenceReportSchema
    .default('kinds')
    .describe(
      '`full` lists each divergence of the write, not one line per kind.',
    ),
});

export type EditArguments = z.infer<typeof editArgumentsSchema>;

export const editResultSchema = writeReportSchema.extend({
  applied: z.int().positive(),
  culled: z
    .array(recordReferenceSchema)
    .describe(
      'The mitigations and assumptions the file held before the batch that the batch culled by taking away their last reference: a threat link, or for an assumption its model link.',
    ),
  culledThreats: z
    .array(threatSchema)
    .describe(
      'The threats the file held before the batch that the batch culled by taking away their last reference, an element attachment or the model link, each as it stood before it went.',
    ),
  dropped: z
    .array(divergenceSchema)
    .describe(
      'What the file held that this version of saer cannot read and the write dropped, as `dropUndeclared` allowed: each key the wire schema does not declare, by its path, and each accent value the model has no key for, by its element.',
    ),
  merged: z
    .array(mergeReportSchema)
    .describe(
      'Each `merge_elements` edit of the batch, in order: the element merged, the element kept, the diagrams whose drawing of the merged element moved onto the kept one or was dropped where the kept one was already drawn, and the threats, assumptions and flows that moved with it.',
    ),
  drawings: z
    .array(changedDrawingSchema)
    .optional()
    .describe(
      'The diagrams the batch redrew, each with the drawing problems it has now, which saer_report `coverage` with section `drawing` lists. Absent where it redrew none.',
    ),
  movedToVersion3: z
    .boolean()
    .describe(
      'Whether the batch moved a Saerskriven YAML file read as version 1 or 2 to version 3, by making the model hold what version 2 cannot. A release that reads only versions 1 and 2 refuses the file whole from then on. Always false for a file read as version 3, and for a Threat Dragon file.',
    ),
});

/** {@link editResultSchema} as the tool advertises it. */
export const editOutputSchema = editResultSchema.extend({
  dropped: z
    .array(divergenceOutputSchema)
    .describe(editResultSchema.shape.dropped.description ?? ''),
});

export type EditResult = z.infer<typeof editResultSchema>;

/** Validate the revision and batch, then check the revision again before replacement. */
export function editModel(
  workspace: ModelWorkspace,
  args: EditArguments,
): Result.Result<EditResult, readonly string[]> {
  return writtenBatch(
    workspace,
    args,
    args.edits.map((edit) => () => Result.succeed([edit])),
    'edit',
  );
}

export const changeArgumentsSchema = revisionArgumentSchema.extend({
  changes: z
    .array(advertisedChangeSchema)
    .min(1)
    .describe(
      'The changes to apply, in order, each `{op, ...fields}`. All or nothing.',
    ),
  dropUndeclared: editArgumentsSchema.shape.dropUndeclared.describe(
    'Drop keys or accents this saer cannot read, rather than refuse the file.',
  ),
  report: editArgumentsSchema.shape.report,
});

export type ChangeArguments = z.infer<typeof changeArgumentsSchema>;

/**
 * {@link editModel} for a `saer_change` batch: each change read by the full
 * schema of its op, then applied as the edits it stands for against the
 * model the changes before it left.
 */
export function changeModel(
  workspace: ModelWorkspace,
  args: ChangeArguments,
): Result.Result<EditResult, readonly string[]> {
  return Result.flatMap(readChanges(args.changes), (changes) =>
    writtenBatch(workspace, args, changeSteps(changes), 'change', (index) => {
      const item = args.changes[index];
      return item === undefined ? 'change' : describedOp(item);
    }),
  );
}

function writtenBatch(
  workspace: ModelWorkspace,
  args: {
    readonly file?: string | undefined;
    readonly revision: string;
    readonly dropUndeclared: boolean;
    readonly report: DivergenceReport;
  },
  steps: readonly EditStep[],
  noun: 'edit' | 'change',
  opAt?: (index: number) => string,
): Result.Result<EditResult, readonly string[]> {
  return pipe(
    namedFile(workspace, args.file),
    Result.mapError(renderWriteFailure),
    Result.flatMap((named) =>
      Result.mapError(
        readModelFile(named.workspace, named.file),
        renderWorkspaceFailure,
      ),
    ),
    Result.flatMap((read) =>
      Result.mapError(
        unchangedSince(resultPath(workspace, read.path), args.revision, read),
        renderWriteFailure,
      ),
    ),
    Result.flatMap((read) =>
      Result.mapBoth(droppable(workspace, read, args.dropUndeclared), {
        onFailure: renderWriteFailure,
        onSuccess: (dropped) => ({ read, dropped }),
      }),
    ),
    Result.flatMap(({ read, dropped }) =>
      Result.mapBoth(applySteps(read.read.model, steps), {
        onFailure: (refused) => renderRefusedEdit(refused, noun, opAt),
        onSuccess: (batch) => ({ read, batch, dropped }),
      }),
    ),
    Result.flatMap((edited) =>
      Result.mapBoth(kept(workspace, edited.read, edited.batch.model), {
        onFailure: renderWriteFailure,
        onSuccess: () => edited,
      }),
    ),
    Result.flatMap(({ read, batch, dropped }) =>
      saved(workspace, read, batch.model, args.report, {
        applied: steps.length,
        culled: [...batch.culled],
        culledThreats: [...batch.culledThreats],
        merged: [...batch.merged],
        dropped: [...dropped],
        ...redrawn(read.read.model, batch.model),
        movedToVersion3: movedToVersion3(read.read, batch.model),
      }),
    ),
  );
}

/** The edited file as the lines its text result carries. */
export function renderEdit(result: EditResult): readonly string[] {
  return [
    `edits applied: ${String(result.applied)}`,
    ...movedToVersion3Lines(result.movedToVersion3),
    ...(result.merged.length === 0
      ? []
      : ['merged:', ...result.merged.map(mergedLine)]),
    'culled:',
    ...(result.culled.length === 0
      ? ['No record culled.']
      : result.culled.map(culledLine)),
    'threats culled:',
    ...(result.culledThreats.length === 0
      ? ['No threat culled.']
      : result.culledThreats.map(culledThreatLine)),
    'dropped:',
    ...(result.dropped.length === 0
      ? ['Nothing dropped.']
      : divergenceLines(result.dropped)),
    ...(result.drawings ?? []).map(drawingLine),
    ...renderWriteReport(result),
    ...(groupsAny(result.divergences)
      ? ['To list each one, a change takes `report` `full`.']
      : []),
  ];
}

function redrawn(before: Model, after: Model): Pick<EditResult, 'drawings'> {
  const drawings = changedDrawings(before, after);
  return drawings.length === 0 ? {} : { drawings: [...drawings] };
}

function drawingLine({ diagram, problems }: ChangedDrawing): string {
  return `drawing problems on ${quotedForTerminal(diagram)}: ${String(problems)}${problems === 0 ? '' : ' (saer_report `coverage` with section `drawing` lists them)'}`;
}

function mergedLine(merge: MergeReport): string {
  return `element ${quotedForTerminal(merge.element)} into ${quotedForTerminal(merge.into)}: placement moved on ${listed(merge.movedOn)}, placement dropped on ${listed(merge.droppedOn)}, threats moved ${listed(merge.threats)}, assumptions moved ${listed(merge.assumptions)}, flows moved ${listed(merge.flows)}`;
}

function listed(ids: readonly string[]): string {
  return ids.length === 0
    ? 'none'
    : ids.map((id) => quotedForTerminal(id)).join(', ');
}

function culledLine(record: RecordReference): string {
  return `${record.kind} ${quotedForTerminal(record.id)}`;
}

function culledThreatLine(threat: Threat): string {
  return `threat ${threatHeadingLine(threat)}`;
}

function movedToVersion3(read: DetectedRead, model: Model): boolean {
  return (
    read.format === 'saerskriven-yaml' &&
    read.statedVersion < 3 &&
    writtenSaerskrivenYamlVersion(model) === 3
  );
}

function kept(
  workspace: ModelWorkspace,
  read: ReadModelFile,
  model: Model,
): Result.Result<void, WriteFailure> {
  const source = retainedSource(read.read);
  const features = featuresLostByEdit(source, read.read.model, model);
  if (features.length === 0) {
    return Result.succeed(undefined);
  }
  const file = resultPath(workspace, read.path);
  return Result.fail(
    WriteFailure.NotKept({
      file,
      format: source.format,
      features,
      target: besideAsYaml(file),
    }),
  );
}

function droppable(
  workspace: ModelWorkspace,
  read: ReadModelFile,
  drop: boolean,
): Result.Result<readonly Divergence[], WriteFailure> {
  const dropped = read.read.divergences.filter(unreadByThisVersion);
  return dropped.length === 0 || drop
    ? Result.succeed(dropped)
    : Result.fail(
        WriteFailure.WouldDrop({
          file: resultPath(workspace, read.path),
          dropped,
        }),
      );
}

function saved(
  workspace: ModelWorkspace,
  read: ReadModelFile,
  model: Model,
  report: DivergenceReport,
  batch: Pick<
    EditResult,
    | 'applied'
    | 'culled'
    | 'culledThreats'
    | 'merged'
    | 'dropped'
    | 'drawings'
    | 'movedToVersion3'
  >,
): Result.Result<EditResult, readonly string[]> {
  const file = resultPath(workspace, read.path);
  return pipe(
    serialized(file, () => writeThrough(model, retainedSource(read.read))),
    Result.flatMap((written) =>
      Result.map(
        replacedFile({ file, path: read.path }, written.output, read.revision),
        (revision): EditResult => ({
          file,
          format: read.read.format,
          ...savedVersion(read.read.format, model),
          revision,
          ...batch,
          divergences: [...divergenceKinds(written.divergences, report)],
        }),
      ),
    ),
    Result.mapError(renderWriteFailure),
  );
}
