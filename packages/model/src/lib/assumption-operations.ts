import { Result } from 'effect';
import type { Assumption, AssumptionStatus } from './assumptions.js';
import type { AssumptionId, ThreatId } from './ids.js';
import type { OperationFailure } from './operation-failures.js';
import type { Model } from './parse.js';
import type { ReferenceCheck } from './references.js';
import {
  addedRecord,
  assumptionRegister,
  editedRecord,
  relinkedRecord,
  removedRecord,
  replacedRecord,
  withId,
  withoutId,
  withRecordStatus,
  type UnknownAssumptionFailure,
} from './records.js';

type AssumptionRecordFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownAssumption' | 'UnknownThreat' }
>;

/** The failures {@link addAssumption} can produce. */
export type AddAssumptionFailure = Extract<
  OperationFailure,
  {
    _tag:
      | 'DuplicateAssumptionId'
      | 'AssumptionWithoutReference'
      | 'UnknownThreat';
  }
>;

/** The failures {@link replaceAssumption} can produce. */
export type ReplaceAssumptionFailure = AssumptionRecordFailure;

/** The failure {@link removeAssumption} can produce. */
export type RemoveAssumptionFailure = UnknownAssumptionFailure;

/** The failures {@link linkAssumption} and {@link unlinkAssumption} can produce. */
export type AssumptionLinkFailure = AssumptionRecordFailure;

/** The failure {@link setAssumptionStatus} can produce. */
export type SetAssumptionStatusFailure = UnknownAssumptionFailure;

/** The failure {@link linkAssumptionToModel} and {@link unlinkAssumptionFromModel} can produce. */
export type AssumptionModelLinkFailure = UnknownAssumptionFailure;

/**
 * Appends `assumption` to the register. Refuses a taken id, an assumption
 * that neither links a threat nor applies to the model, and a link to a
 * threat the model does not hold.
 * With `references` `'later'`, a threat id that names nothing the model
 * holds is the caller's to check.
 */
export function addAssumption(
  model: Model,
  assumption: Assumption,
  references: ReferenceCheck = 'now',
): Result.Result<Model, AddAssumptionFailure> {
  return addedRecord(model, assumptionRegister, assumption, references);
}

/**
 * Swaps the assumption carrying `assumption.id` for `assumption` in place.
 * A replacement that leaves the assumption no threat link and no model link
 * removes it instead, unless it already had neither.
 * With `references` `'later'`, a threat id that names nothing the model
 * holds is the caller's to check.
 */
export function replaceAssumption(
  model: Model,
  assumption: Assumption,
  references: ReferenceCheck = 'now',
): Result.Result<Model, ReplaceAssumptionFailure> {
  return replacedRecord(model, assumptionRegister, assumption, references);
}

/**
 * Drops the assumption named by `assumptionId`. This is an explicit
 * removal, not a cull, and the threats it rested on are untouched.
 */
export function removeAssumption(
  model: Model,
  assumptionId: AssumptionId,
): Result.Result<Model, RemoveAssumptionFailure> {
  return removedRecord(model, assumptionRegister, assumptionId);
}

/**
 * Links the assumption to the threat. A link the assumption already holds
 * returns the model it was given.
 * With `references` `'later'`, a threat id that names nothing the model
 * holds is the caller's to check.
 */
export function linkAssumption(
  model: Model,
  assumptionId: AssumptionId,
  threatId: ThreatId,
  references: ReferenceCheck = 'now',
): Result.Result<Model, AssumptionLinkFailure> {
  return relinkedRecord(
    model,
    assumptionRegister,
    assumptionId,
    threatId,
    withId,
    references,
  );
}

/**
 * Unlinks the assumption from the threat, removing the assumption where
 * that was its last threat link and it does not apply to the model. A link
 * the assumption does not hold returns the model it was given.
 */
export function unlinkAssumption(
  model: Model,
  assumptionId: AssumptionId,
  threatId: ThreatId,
): Result.Result<Model, AssumptionLinkFailure> {
  return relinkedRecord(
    model,
    assumptionRegister,
    assumptionId,
    threatId,
    withoutId,
  );
}

/**
 * Sets the status of one assumption, and nothing else. The status it
 * already has returns the model it was given.
 */
export function setAssumptionStatus(
  model: Model,
  assumptionId: AssumptionId,
  status: AssumptionStatus,
): Result.Result<Model, SetAssumptionStatusFailure> {
  return withRecordStatus(model, assumptionRegister, assumptionId, status);
}

/**
 * Applies the assumption to the model. An assumption that already applies
 * returns the model it was given.
 */
export function linkAssumptionToModel(
  model: Model,
  assumptionId: AssumptionId,
): Result.Result<Model, AssumptionModelLinkFailure> {
  return withModelLink(model, assumptionId, true);
}

/**
 * Takes the model link away from the assumption, removing the assumption
 * where it links no threat. An assumption that does not apply returns the
 * model it was given.
 */
export function unlinkAssumptionFromModel(
  model: Model,
  assumptionId: AssumptionId,
): Result.Result<Model, AssumptionModelLinkFailure> {
  return withModelLink(model, assumptionId, false);
}

function withModelLink(
  model: Model,
  assumptionId: AssumptionId,
  appliesToModel: boolean,
): Result.Result<Model, AssumptionModelLinkFailure> {
  return editedRecord(model, assumptionRegister, assumptionId, (held) =>
    Result.succeed(
      held.appliesToModel === appliesToModel
        ? held
        : { ...held, appliesToModel },
    ),
  );
}
