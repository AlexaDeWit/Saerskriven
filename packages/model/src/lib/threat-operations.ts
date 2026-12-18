import { Result } from 'effect';
import type { ElementId, ThreatId } from './ids.js';
import { OperationFailure } from './operation-failures.js';
import type { Model } from './parse.js';
import {
  assumptionRegister,
  culledAfter,
  mitigationRegister,
  threatHasReference,
  withId,
  withoutId,
  type UnknownThreatFailure,
} from './records.js';
import { unknownElementIn, type ReferenceCheck } from './references.js';
import type { Threat } from './threats.js';

/** The failures {@link addThreat} can produce. */
export type AddThreatFailure = Extract<
  OperationFailure,
  { _tag: 'DuplicateThreatId' | 'ReusedThreatNumber' | 'UnknownElement' }
>;

/** The failure {@link removeThreat} can produce. */
export type RemoveThreatFailure = UnknownThreatFailure;

/** The failures {@link replaceThreat} can produce. */
export type ReplaceThreatFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownThreat' | 'ChangedThreatNumber' | 'UnknownElement' }
>;

type ThreatLinkFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownThreat' | 'UnknownElement' }
>;

/** The failures {@link attachThreat} can produce. */
export type AttachThreatFailure = ThreatLinkFailure;

/** The failures {@link detachThreat} can produce. */
export type DetachThreatFailure = ThreatLinkFailure;

/** The failure {@link linkThreatToModel} and {@link unlinkThreatFromModel} can produce. */
export type ThreatModelLinkFailure = UnknownThreatFailure;

/**
 * Appends `threat` to the register and advances the last issued number to
 * its number, which must be above the last issued ({@link nextThreatNumber}
 * yields the lowest such number). Fails on a taken id, a spent number, or a
 * link to an element the model does not hold, a link `references` `'later'`
 * leaves to the caller.
 */
export function addThreat(
  model: Model,
  threat: Threat,
  references: ReferenceCheck = 'now',
): Result.Result<Model, AddThreatFailure> {
  if (model.threats.some((candidate) => candidate.id === threat.id)) {
    return Result.fail(
      OperationFailure.DuplicateThreatId({ threatId: threat.id }),
    );
  }
  if (threat.number <= model.lastIssuedThreatNumber) {
    return Result.fail(
      OperationFailure.ReusedThreatNumber({ number: threat.number }),
    );
  }
  const unlinkable = unknownElementIn(
    model.elements,
    threat.elements,
    references,
  );
  if (unlinkable) {
    return Result.fail(
      OperationFailure.UnknownElement({ elementId: unlinkable }),
    );
  }
  return Result.succeed({
    ...model,
    threats: [...model.threats, threat],
    lastIssuedThreatNumber: threat.number,
  });
}

/**
 * Returns a new model without the threat named by `threatId`. Every
 * mitigation and assumption loses its link to it, and a record whose last
 * reference it was goes with it: an assumption that applies to the model
 * stays. No new threat takes the removed threat's number, though a paste
 * can restore a threat under it (`insertFragment`). Fails when the
 * threat is unknown.
 */
export function removeThreat(
  model: Model,
  threatId: ThreatId,
): Result.Result<Model, RemoveThreatFailure> {
  return Result.map(heldThreat(model, threatId), () =>
    withoutThreatLinks(
      {
        ...model,
        threats: model.threats.filter((threat) => threat.id !== threatId),
      },
      threatId,
    ),
  );
}

/**
 * `model` with `relink` applied to every threat, the threats that leaves
 * with no reference removed, and {@link removeThreat}'s cascade run for each
 * of them. A threat's references are the ones {@link threatHasReference}
 * reads. A threat that had none before the relink stays, so a file read
 * with one keeps it. This is the package's own helper, not part of its
 * public surface: outside it, {@link droppedThreats} is how a caller learns
 * what a cull took.
 */
export function withCulledThreats(
  model: Model,
  relink: (threat: Threat) => Threat,
): Model {
  const kept = culledAfter(model.threats, threatHasReference, relink);
  const keptIds = new Set(kept.map((threat) => threat.id));
  return model.threats
    .filter((threat) => !keptIds.has(threat.id))
    .reduce<Model>(
      (current, threat) => withoutThreatLinks(current, threat.id),
      {
        ...model,
        threats: kept,
      },
    );
}

/** The threats `before` holds and `after` does not, in register order. */
export function droppedThreats(before: Model, after: Model): Threat[] {
  const held = new Set(after.threats.map((threat) => threat.id));
  return before.threats.filter((threat) => !held.has(threat.id));
}

/**
 * Swaps the threat carrying `threat.id` for `threat` in place, culling it
 * where the swap takes its last reference away, with the cascade
 * {@link removeThreat} carries. Every field but the id and the number is the
 * caller's to change. A threat that already had no reference keeps that
 * standing whatever else the replacement changes. Fails on an unknown
 * threat, a changed number, or a link to an element the model does not hold,
 * a link `references` `'later'` leaves to the caller.
 */
export function replaceThreat(
  model: Model,
  threat: Threat,
  references: ReferenceCheck = 'now',
): Result.Result<Model, ReplaceThreatFailure> {
  return Result.flatMap(
    heldThreat(model, threat.id),
    (replaced): Result.Result<Model, ReplaceThreatFailure> => {
      if (replaced.number !== threat.number) {
        return Result.fail(
          OperationFailure.ChangedThreatNumber({
            threatId: threat.id,
            number: threat.number,
          }),
        );
      }
      const unlinkable = unknownElementIn(
        model.elements,
        threat.elements,
        references,
      );
      return unlinkable
        ? Result.fail(
            OperationFailure.UnknownElement({ elementId: unlinkable }),
          )
        : Result.succeed(withThreat(model, threat));
    },
  );
}

/**
 * Links the element to the threat. Attaching an element the threat already
 * carries changes nothing. Fails when either id names nothing, though with
 * `references` `'later'` an element id that names nothing is the caller's
 * to check.
 */
export function attachThreat(
  model: Model,
  threatId: ThreatId,
  elementId: ElementId,
  references: ReferenceCheck = 'now',
): Result.Result<Model, AttachThreatFailure> {
  return Result.map(
    linkableThreat(model, threatId, elementId, references),
    (threat) =>
      withThreat(model, {
        ...threat,
        elements: withId(threat.elements, elementId),
      }),
  );
}

/**
 * Unlinks the element from the threat, removing the threat where that was
 * its last reference, with {@link removeThreat}'s cascade. A threat that
 * applies to the model stays, attached to nothing. Detaching an element the
 * threat does not carry changes nothing. Fails when either id names nothing.
 * {@link droppedThreats} says whether the threat went.
 */
export function detachThreat(
  model: Model,
  threatId: ThreatId,
  elementId: ElementId,
): Result.Result<Model, DetachThreatFailure> {
  return Result.map(linkableThreat(model, threatId, elementId), (threat) =>
    withThreat(model, {
      ...threat,
      elements: withoutId(threat.elements, elementId),
    }),
  );
}

/**
 * Applies the threat to the model. A threat that already applies returns
 * the model it was given.
 */
export function linkThreatToModel(
  model: Model,
  threatId: ThreatId,
): Result.Result<Model, ThreatModelLinkFailure> {
  return withModelLink(model, threatId, true);
}

/**
 * Takes the model link away from the threat, removing the threat where it
 * names no element, with {@link removeThreat}'s cascade. A threat that does
 * not apply returns the model it was given.
 */
export function unlinkThreatFromModel(
  model: Model,
  threatId: ThreatId,
): Result.Result<Model, ThreatModelLinkFailure> {
  return withModelLink(model, threatId, false);
}

/**
 * One above the number the model last issued, so a removed threat's number
 * is never handed out again.
 */
export function nextThreatNumber(model: Model): number {
  return model.lastIssuedThreatNumber + 1;
}

function heldThreat(
  model: Model,
  threatId: ThreatId,
): Result.Result<Threat, UnknownThreatFailure> {
  return Result.fromNullishOr(
    model.threats.find((candidate) => candidate.id === threatId),
    () => OperationFailure.UnknownThreat({ threatId }),
  );
}

function withThreat(model: Model, next: Threat): Model {
  return withCulledThreats(model, (threat) =>
    threat.id === next.id ? next : threat,
  );
}

function withModelLink(
  model: Model,
  threatId: ThreatId,
  appliesToModel: boolean,
): Result.Result<Model, ThreatModelLinkFailure> {
  return Result.map(heldThreat(model, threatId), (held) =>
    held.appliesToModel === appliesToModel
      ? model
      : withThreat(model, { ...held, appliesToModel }),
  );
}

function withoutThreatLinks(model: Model, threatId: ThreatId): Model {
  const unlinked = <Linked extends { readonly threats: ThreatId[] }>(
    record: Linked,
  ): Linked => ({
    ...record,
    threats: withoutId(record.threats, threatId),
  });
  return {
    ...model,
    mitigations: culledAfter(
      model.mitigations,
      mitigationRegister.referenced,
      unlinked,
    ),
    assumptions: culledAfter(
      model.assumptions,
      assumptionRegister.referenced,
      unlinked,
    ),
  };
}

function linkableThreat(
  model: Model,
  threatId: ThreatId,
  elementId: ElementId,
  references: ReferenceCheck = 'now',
): Result.Result<Threat, ThreatLinkFailure> {
  return Result.flatMap(
    heldThreat(model, threatId),
    (threat): Result.Result<Threat, ThreatLinkFailure> =>
      unknownElementIn(model.elements, [elementId], references) === undefined
        ? Result.succeed(threat)
        : Result.fail(OperationFailure.UnknownElement({ elementId })),
  );
}
