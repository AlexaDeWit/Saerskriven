import type { Model } from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { changeSteps, readChanges } from './change.js';
import {
  changeArgumentsSchema,
  writtenBatch,
  type EditResult,
} from './edit.js';
import {
  applySteps,
  modelEditSchema,
  type AppliedBatch,
  type EditStep,
  type RefusedEdit,
} from './edits.js';
import type { ModelWorkspace } from './workspace.js';

/** One edit as a spec writes it, before the schema fills its defaults in. */
export type EditInput = z.input<typeof modelEditSchema>;

type ChangeInput = Parameters<typeof readChanges>[0][number];

type PutInput = ChangeInput & {
  readonly op: 'put';
  readonly record: 'threat' | 'mitigation' | 'assumption';
};

/**
 * One item of a spec's batch: an edit a change comes to, named by the op the
 * model applies, or the `put` of a threat, a mitigation or an assumption
 * where a spec patches a held one.
 */
export type BatchInput = EditInput | PutInput;

/** A spec's batch as the steps `saer_change` hands the model. */
export function batchSteps(batch: readonly BatchInput[]): readonly EditStep[] {
  return batch.flatMap((item) =>
    item.op === 'put'
      ? changeSteps(Result.getOrThrow(readChanges([item])))
      : [() => Result.succeed([modelEditSchema.parse(item)])],
  );
}

/** A spec's batch applied to `model`, with no file behind it. */
export function applyBatch(
  model: Model,
  batch: readonly BatchInput[],
): Result.Result<AppliedBatch, RefusedEdit> {
  return applySteps(model, batchSteps(batch));
}

const batchOptionsSchema = changeArgumentsSchema.omit({ changes: true });

/** What a spec says of a write beside its batch, as `saer_change` takes it. */
export type BatchOptions = z.input<typeof batchOptionsSchema>;

/** A spec's batch written to its file as `saer_change` writes one. */
export function writeBatch(
  workspace: ModelWorkspace,
  options: BatchOptions,
  batch: readonly BatchInput[],
): Result.Result<EditResult, readonly string[]> {
  return writtenBatch(
    workspace,
    batchOptionsSchema.parse(options),
    batchSteps(batch),
    (index) => batch[index]?.op ?? 'none',
  );
}
