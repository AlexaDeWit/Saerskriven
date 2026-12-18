import type { Result } from 'effect';
import type { MitigationId, ThreatId } from './ids.js';
import type { Mitigation, MitigationStatus } from './mitigations.js';
import type { OperationFailure } from './operation-failures.js';
import type { Model } from './parse.js';
import type { ReferenceCheck } from './references.js';
import {
  addedRecord,
  mitigationRegister,
  relinkedRecord,
  removedRecord,
  replacedRecord,
  withId,
  withoutId,
  withRecordStatus,
  type UnknownMitigationFailure,
} from './records.js';

type MitigationRecordFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownMitigation' | 'UnknownThreat' }
>;

/** The failures {@link addMitigation} can produce. */
export type AddMitigationFailure = Extract<
  OperationFailure,
  { _tag: 'DuplicateMitigationId' | 'RecordWithoutThreat' | 'UnknownThreat' }
>;

/** The failures {@link replaceMitigation} can produce. */
export type ReplaceMitigationFailure = MitigationRecordFailure;

/** The failure {@link removeMitigation} can produce. */
export type RemoveMitigationFailure = UnknownMitigationFailure;

/** The failures {@link linkMitigation} and {@link unlinkMitigation} can produce. */
export type MitigationLinkFailure = MitigationRecordFailure;

/** The failure {@link setMitigationStatus} can produce. */
export type SetMitigationStatusFailure = UnknownMitigationFailure;

/**
 * Appends `mitigation` to the register. Refuses a taken id, a mitigation
 * linked to no threat, and a link to a threat the model does not hold.
 * With `references` `'later'`, a threat id that names nothing the model
 * holds is the caller's to check.
 */
export function addMitigation(
  model: Model,
  mitigation: Mitigation,
  references: ReferenceCheck = 'now',
): Result.Result<Model, AddMitigationFailure> {
  return addedRecord(model, mitigationRegister, mitigation, references);
}

/**
 * Swaps the mitigation carrying `mitigation.id` for `mitigation` in place.
 * A replacement that takes the mitigation from one or more threat links to
 * none removes it instead. One that already had no link stays.
 * With `references` `'later'`, a threat id that names nothing the model
 * holds is the caller's to check.
 */
export function replaceMitigation(
  model: Model,
  mitigation: Mitigation,
  references: ReferenceCheck = 'now',
): Result.Result<Model, ReplaceMitigationFailure> {
  return replacedRecord(model, mitigationRegister, mitigation, references);
}

/**
 * Drops the mitigation named by `mitigationId`. This is an explicit
 * removal, not a cull, and the threats it addressed are untouched.
 */
export function removeMitigation(
  model: Model,
  mitigationId: MitigationId,
): Result.Result<Model, RemoveMitigationFailure> {
  return removedRecord(model, mitigationRegister, mitigationId);
}

/**
 * Links the mitigation to the threat. A link the mitigation already holds
 * returns the model it was given.
 * With `references` `'later'`, a threat id that names nothing the model
 * holds is the caller's to check.
 */
export function linkMitigation(
  model: Model,
  mitigationId: MitigationId,
  threatId: ThreatId,
  references: ReferenceCheck = 'now',
): Result.Result<Model, MitigationLinkFailure> {
  return relinkedRecord(
    model,
    mitigationRegister,
    mitigationId,
    threatId,
    withId,
    references,
  );
}

/**
 * Unlinks the mitigation from the threat, removing the mitigation where
 * that was its last link. A link the mitigation does not hold returns the
 * model it was given.
 */
export function unlinkMitigation(
  model: Model,
  mitigationId: MitigationId,
  threatId: ThreatId,
): Result.Result<Model, MitigationLinkFailure> {
  return relinkedRecord(
    model,
    mitigationRegister,
    mitigationId,
    threatId,
    withoutId,
  );
}

/**
 * Sets the status of one mitigation, and nothing else. The status it
 * already has returns the model it was given.
 */
export function setMitigationStatus(
  model: Model,
  mitigationId: MitigationId,
  status: MitigationStatus,
): Result.Result<Model, SetMitigationStatusFailure> {
  return withRecordStatus(model, mitigationRegister, mitigationId, status);
}
