import { Result } from 'effect';
import type { Assumption, AssumptionStatus } from './assumptions.js';
import type { AssumptionId, ElementId, ThreatId } from './ids.js';
import { OperationFailure } from './operation-failures.js';
import type { Model } from './parse.js';
import { unknownElementIn, type ReferenceCheck } from './references.js';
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

type UnknownElementFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownElement' }
>;

/** The failures {@link addAssumption} can produce. */
export type AddAssumptionFailure = Extract<
  OperationFailure,
  {
    _tag:
      | 'DuplicateAssumptionId'
      | 'AssumptionWithoutReference'
      | 'UnknownThreat'
      | 'UnknownElement';
  }
>;

/** The failures {@link replaceAssumption} can produce. */
export type ReplaceAssumptionFailure =
  | AssumptionRecordFailure
  | UnknownElementFailure;

/** The failure {@link removeAssumption} can produce. */
export type RemoveAssumptionFailure = UnknownAssumptionFailure;

/** The failures {@link linkAssumption} and {@link unlinkAssumption} can produce. */
export type AssumptionLinkFailure = AssumptionRecordFailure;

/** The failure {@link setAssumptionStatus} can produce. */
export type SetAssumptionStatusFailure = UnknownAssumptionFailure;

/** The failure {@link linkAssumptionToModel} and {@link unlinkAssumptionFromModel} can produce. */
export type AssumptionModelLinkFailure = UnknownAssumptionFailure;

/** The failures {@link linkAssumptionToElement} and {@link unlinkAssumptionFromElement} can produce. */
export type AssumptionElementLinkFailure =
  | UnknownAssumptionFailure
  | UnknownElementFailure;

/**
 * Appends `assumption` to the register. Refuses a taken id, an assumption
 * that links no threat and no element and does not apply to the model, and a
 * link to a threat or an element the model does not hold.
 * With `references` `'later'`, a threat or element id that names nothing the
 * model holds is the caller's to check.
 */
export function addAssumption(
  model: Model,
  assumption: Assumption,
  references: ReferenceCheck = 'now',
): Result.Result<Model, AddAssumptionFailure> {
  return Result.flatMap(
    addedRecord(model, assumptionRegister, assumption, references),
    (added): Result.Result<Model, AddAssumptionFailure> =>
      resolvedElements(model, assumption, references, added),
  );
}

/**
 * Swaps the assumption carrying `assumption.id` for `assumption` in place.
 * A replacement that leaves the assumption no threat link, no element link
 * and no model link removes it instead, unless it already had none.
 * With `references` `'later'`, a threat or element id that names nothing the
 * model holds is the caller's to check.
 */
export function replaceAssumption(
  model: Model,
  assumption: Assumption,
  references: ReferenceCheck = 'now',
): Result.Result<Model, ReplaceAssumptionFailure> {
  return Result.flatMap(
    replacedRecord(model, assumptionRegister, assumption, references),
    (replaced): Result.Result<Model, ReplaceAssumptionFailure> =>
      resolvedElements(model, assumption, references, replaced),
  );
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
 * that was its last reference. A link the assumption does not hold returns
 * the model it was given.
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
 * where it links no threat and no element. An assumption that does not apply
 * returns the model it was given.
 */
export function unlinkAssumptionFromModel(
  model: Model,
  assumptionId: AssumptionId,
): Result.Result<Model, AssumptionModelLinkFailure> {
  return withModelLink(model, assumptionId, false);
}

/**
 * Links the assumption to the element, on every diagram that places it. A
 * link the assumption already holds returns the model it was given.
 * With `references` `'later'`, an element id that names nothing the model
 * holds is the caller's to check.
 */
export function linkAssumptionToElement(
  model: Model,
  assumptionId: AssumptionId,
  elementId: ElementId,
  references: ReferenceCheck = 'now',
): Result.Result<Model, AssumptionElementLinkFailure> {
  return withElementLink(model, assumptionId, elementId, withId, references);
}

/**
 * Unlinks the assumption from the element, removing the assumption where
 * that was its last reference. A link the assumption does not hold returns
 * the model it was given.
 */
export function unlinkAssumptionFromElement(
  model: Model,
  assumptionId: AssumptionId,
  elementId: ElementId,
): Result.Result<Model, AssumptionElementLinkFailure> {
  return withElementLink(model, assumptionId, elementId, withoutId);
}

function withElementLink(
  model: Model,
  assumptionId: AssumptionId,
  elementId: ElementId,
  relink: (elements: readonly ElementId[], elementId: ElementId) => ElementId[],
  references: ReferenceCheck = 'now',
): Result.Result<Model, AssumptionElementLinkFailure> {
  return editedRecord(
    model,
    assumptionRegister,
    assumptionId,
    (held): Result.Result<Assumption, UnknownElementFailure> => {
      if (
        unknownElementIn(model.elements, [elementId], references) !== undefined
      ) {
        return Result.fail(OperationFailure.UnknownElement({ elementId }));
      }
      const elements = relink(held.elements, elementId);
      return Result.succeed(
        elements.length === held.elements.length ? held : { ...held, elements },
      );
    },
  );
}

function resolvedElements<Edited>(
  model: Model,
  assumption: Assumption,
  references: ReferenceCheck,
  edited: Edited,
): Result.Result<Edited, UnknownElementFailure> {
  const unlinkable = unknownElementIn(
    model.elements,
    assumption.elements,
    references,
  );
  return unlinkable === undefined
    ? Result.succeed(edited)
    : Result.fail(OperationFailure.UnknownElement({ elementId: unlinkable }));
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
