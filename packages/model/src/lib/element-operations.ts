import { Result } from 'effect';
import {
  diagramIndexOf,
  emptyNameFailure,
  flowEndpointFailure,
  invalidRelationships,
  locatedDrawn,
  locatedElement,
  withDiagram,
  withElement,
  withPlacement,
  withStoredName,
  type UndrawnElementFailure,
  type UnknownElementFailure,
} from './diagram-edits.js';
import { storedSize, type Decimals } from './decimals.js';
import { elementOf, placementOf } from './drawing.js';
import type { DrawnElement } from './drawn-elements.js';
import {
  resized,
  sameGeometry,
  storedElement,
  translatedElement,
} from './element-geometry.js';
import {
  elementPropertiesSchema,
  type ElementProperties,
} from './element-properties.js';
import {
  elementSchema,
  type Element,
  type ElementDetailsChange,
  type FlowEndpoint,
} from './elements.js';
import type { Point, Size } from './geometry.js';
import type { DiagramId, ElementId } from './ids.js';
import { linksOf, sameLinks, withLinks } from './links.js';
import { sameItems } from './lists.js';
import { normalizedTags, sameTags, tagsOf, withTags } from './tags.js';
import { OperationFailure } from './operation-failures.js';
import type { Model } from './parse.js';
import { toParseIssues } from './parse-issue.js';
import type { Accent, Placement } from './placements.js';
import { withPlacedEnds } from './placed-ends.js';
import { assumptionHasReference, culledAfter, withoutId } from './records.js';
import { elementsById, type ReferenceCheck } from './references.js';
import {
  relationshipList,
  relistedRelationships,
  type RelationshipField,
} from './relationships.js';
import { firstRefusedCharacter } from './text.js';
import { withCulledThreats } from './threat-operations.js';

/** The failures {@link addElement} can produce. */
export type AddElementFailure = Extract<
  OperationFailure,
  {
    _tag:
      | 'UnknownDiagram'
      | 'DuplicateElementId'
      | 'EmptyName'
      | 'InvalidFlowEndpoint'
      | 'InvalidElementRelationship';
  }
>;

/** The failure {@link removeElement} can produce. */
export type RemoveElementFailure = UnknownElementFailure;

/** The failures {@link moveElement} can produce. */
export type MoveElementFailure = UndrawnElementFailure;

/** The failures {@link resizeElement} can produce. */
export type ResizeElementFailure =
  | UndrawnElementFailure
  | Extract<OperationFailure, { _tag: 'NotResizable' }>;

/** The failures {@link renameElement} can produce. */
export type RenameElementFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownElement' | 'EmptyName' | 'RefusedCharacter' }
>;

/** The failures {@link editNote} can produce. */
export type EditNoteFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownElement' | 'NotTextElement' | 'RefusedCharacter' }
>;

/** The failures {@link setElementDetails} can produce. */
export type SetElementDetailsFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownElement' | 'RefusedCharacter' }
>;

/** The failures {@link setAccent} can produce. */
export type SetAccentFailure = UndrawnElementFailure;

/** The failures {@link setElementProperties} can produce. */
export type SetElementPropertiesFailure = Extract<
  OperationFailure,
  {
    _tag:
      | 'UnknownElement'
      | 'InvalidElementProperties'
      | 'InvalidElementRelationship';
  }
>;

/**
 * Adds `element` to the model and places it on the diagram `diagramId` names,
 * with the geometry and accent it is drawn with. Requires an existing diagram,
 * a new ID, a name that is more than white space on every kind but a flow and
 * a text note, flow ends `reconnectFlow` would accept, and boundary references
 * that resolve in the model. A flow or a text note named with white space
 * alone is stored unnamed, as `''`.
 * The element's whole geometry is stored at `decimals`, and as given where no
 * count is named. With `references` `'later'`, a boundary reference that
 * names nothing the model holds is the caller's to check.
 */
export function addElement(
  model: Model,
  diagramId: DiagramId,
  element: DrawnElement,
  decimals?: Decimals,
  references: ReferenceCheck = 'now',
): Result.Result<Model, AddElementFailure> {
  return Result.flatMap(
    diagramIndexOf(model, diagramId),
    (diagramIndex): Result.Result<Model, AddElementFailure> => {
      if (model.elements.some(({ id }) => id === element.id)) {
        return Result.fail(
          OperationFailure.DuplicateElementId({ elementId: element.id }),
        );
      }
      const facts = elementOf(element);
      const known = elementsById([...model.elements, facts]);
      const failure =
        emptyNameFailure(facts) ??
        flowEndpointFailure(model, facts, model.diagrams[diagramIndex]) ??
        invalidRelationships(facts, known, references);
      if (failure !== undefined) {
        return Result.fail(failure);
      }
      const stored = withStoredName(storedElement(element, decimals));
      return Result.succeed(
        withDiagram(
          { ...model, elements: [...model.elements, elementOf(stored)] },
          diagramIndex,
          (held) => ({
            ...held,
            placements: [...held.placements, placementOf(stored)],
          }),
        ),
      );
    },
  );
}

/**
 * Removes an element from the model and from every diagram, and its threat,
 * assumption and boundary references. A threat the element was the last
 * reference of goes with it, carrying the cascade {@link removeThreat} does,
 * and one that applies to the model stays. So does an assumption whose last
 * reference was the element, or a threat that went with it. Attached flows
 * keep their identity and acquire free endpoints, on each diagram at the
 * removed element's anchor there, stored at `decimals`.
 */
export function removeElement(
  model: Model,
  elementId: ElementId,
  decimals?: Decimals,
): Result.Result<Model, RemoveElementFailure> {
  return Result.map(locatedElement(model, elementId), () => {
    const trimmed = withPlacedEnds(
      model,
      {
        ...model,
        elements: model.elements
          .filter((element) => element.id !== elementId)
          .map((element) =>
            relistedRelationships(element, (ids) =>
              ids?.filter((id) => id !== elementId),
            ),
          )
          .map((element) =>
            element.kind === 'flow'
              ? {
                  ...element,
                  source: detached(element.source, elementId),
                  target: detached(element.target, elementId),
                }
              : element,
          ),
        diagrams: model.diagrams.map((diagram) => ({
          ...diagram,
          placements: diagram.placements.filter(
            (placement) => placement.element !== elementId,
          ),
        })),
      },
      decimals,
    );
    return withCulledThreats(
      {
        ...trimmed,
        assumptions: culledAfter(
          trimmed.assumptions,
          assumptionHasReference,
          (assumption) =>
            assumption.elements.includes(elementId)
              ? {
                  ...assumption,
                  elements: withoutId(assumption.elements, elementId),
                }
              : assumption,
        ),
      },
      (threat) => ({
        ...threat,
        elements: withoutId(threat.elements, elementId),
      }),
    );
  });
}

/**
 * Translates the element's geometry on the diagram `diagramId` names:
 * positions, waypoints, and free endpoints. Attached endpoints keep following
 * their elements. Each point the move writes is stored at `decimals`, so a
 * move by a whole offset from 123.63636363636364 at one decimal lands on a
 * number of one decimal, and a size is left as stored. A move that would
 * store every number as it already is returns the same model.
 */
export function moveElement(
  model: Model,
  diagramId: DiagramId,
  elementId: ElementId,
  offset: Point,
  decimals?: Decimals,
): Result.Result<Model, MoveElementFailure> {
  return Result.map(
    locatedDrawn(model, diagramId, elementId),
    ({ diagramIndex, drawn }) => {
      const moved = translatedElement(drawn, offset, decimals);
      return sameGeometry(drawn, moved)
        ? model
        : withPlacement(model, diagramIndex, placementOf(moved));
    },
  );
}

/**
 * Resizes an element that carries an extent on the diagram `diagramId`
 * names. The caller supplies a schema-valid size, which is stored at
 * `decimals` and is schema-valid there too. The position is left as stored.
 * A resize that would store the size the element already has returns the
 * same model.
 */
export function resizeElement(
  model: Model,
  diagramId: DiagramId,
  elementId: ElementId,
  size: Size,
  decimals?: Decimals,
): Result.Result<Model, ResizeElementFailure> {
  return Result.flatMap(
    locatedDrawn(model, diagramId, elementId),
    ({ diagramIndex, drawn }): Result.Result<Model, ResizeElementFailure> => {
      const next = resized(drawn, storedSize(size, decimals));
      if (next === undefined) {
        return Result.fail(OperationFailure.NotResizable({ elementId }));
      }
      return Result.succeed(
        sameGeometry(drawn, next)
          ? model
          : withPlacement(model, diagramIndex, placementOf(next)),
      );
    },
  );
}

/**
 * Renames any element, rejecting characters refused by the model and, on
 * every kind but a flow and a text note, an empty name. Clearing a flow's or a
 * text note's name, or naming it with white space alone, leaves it unnamed as
 * `''`. A name the element already holds returns the same model.
 */
export function renameElement(
  model: Model,
  elementId: ElementId,
  name: string,
): Result.Result<Model, RenameElementFailure> {
  return Result.flatMap(
    locatedElement(model, elementId),
    (located): Result.Result<Model, RenameElementFailure> => {
      const renamed = withStoredName({ ...located.element, name });
      const refusal =
        emptyNameFailure(renamed) ?? refusedCharacter(elementId, name);
      if (refusal !== undefined) {
        return Result.fail(refusal);
      }
      return Result.succeed(
        renamed.name === located.element.name
          ? model
          : withElement(model, renamed),
      );
    },
  );
}

/** Changes a canvas note's text. Empty text is valid. */
export function editNote(
  model: Model,
  elementId: ElementId,
  text: string,
): Result.Result<Model, EditNoteFailure> {
  return Result.flatMap(
    locatedElement(model, elementId),
    (located): Result.Result<Model, EditNoteFailure> => {
      if (located.element.kind !== 'text') {
        return Result.fail(OperationFailure.NotTextElement({ elementId }));
      }
      const refusal = refusedCharacter(elementId, text);
      return refusal === undefined
        ? Result.succeed(
            withElement(model, {
              ...located.element,
              text,
            }),
          )
        : Result.fail(refusal);
    },
  );
}

/**
 * Replaces the description, scope, link and tag fields `change` names on any
 * element kind and keeps the others, returning the same model where nothing
 * differs. Tags are trimmed, and one given twice is kept once.
 * The scope flag and its reason are independent, so clearing the flag keeps
 * the reason. Where both texts carry a refused character, the failure
 * points into the description.
 */
export function setElementDetails(
  model: Model,
  elementId: ElementId,
  change: ElementDetailsChange,
): Result.Result<Model, SetElementDetailsFailure> {
  return Result.flatMap(
    locatedElement(model, elementId),
    (located): Result.Result<Model, SetElementDetailsFailure> => {
      const refusal =
        refusedCharacter(elementId, change.description ?? '') ??
        refusedCharacter(elementId, change.reasonOutOfScope ?? '');
      if (refusal !== undefined) {
        return Result.fail(refusal);
      }
      const held = located.element;
      const next = withTags(
        withLinks(
          {
            ...held,
            description: change.description ?? held.description,
            outOfScope: change.outOfScope ?? held.outOfScope,
            reasonOutOfScope: change.reasonOutOfScope ?? held.reasonOutOfScope,
          },
          change.links ?? linksOf(held),
        ),
        change.tags === undefined ? tagsOf(held) : normalizedTags(change.tags),
      );
      return Result.succeed(
        next.description === held.description &&
          next.outOfScope === held.outOfScope &&
          next.reasonOutOfScope === held.reasonOutOfScope &&
          sameLinks(linksOf(next), linksOf(held)) &&
          sameTags(tagsOf(next), tagsOf(held))
          ? model
          : withElement(model, next),
      );
    },
  );
}

/**
 * Gives every element `elementIds` names the accent `accent` on the diagram
 * `diagramId` names, or clears theirs there where it is undefined, in one
 * model. An id naming no element the diagram draws refuses the whole edit.
 * Where every element named already holds `accent` there, the same model
 * comes back.
 */
export function setAccent(
  model: Model,
  diagramId: DiagramId,
  elementIds: readonly ElementId[],
  accent: Accent | undefined,
): Result.Result<Model, SetAccentFailure> {
  return [...new Set(elementIds)].reduce<
    Result.Result<Model, SetAccentFailure>
  >(
    (outcome, elementId) =>
      Result.flatMap(outcome, (current) =>
        withAccentOn(current, diagramId, elementId, accent),
      ),
    Result.succeed(model),
  );
}

/**
 * Validates a property edit for the existing element kind. Unknown values
 * clear only explicitly named fields. The edited element's text and its
 * relationship targets are validated, and every field the patch does not name
 * keeps its value. With `references` `'later'`, a relationship target that
 * names nothing the model holds is the caller's to check.
 */
export function setElementProperties(
  model: Model,
  elementId: ElementId,
  properties: ElementProperties,
  references: ReferenceCheck = 'now',
): Result.Result<Model, SetElementPropertiesFailure> {
  return Result.flatMap(
    locatedElement(model, elementId),
    (located): Result.Result<Model, SetElementPropertiesFailure> => {
      const patch = elementPropertiesSchema.safeParse(properties);
      if (!patch.success) {
        return Result.fail(
          OperationFailure.InvalidElementProperties({
            elementId,
            issues: toParseIssues(patch.error.issues, properties),
          }),
        );
      }
      if (patch.data.kind !== located.element.kind) {
        return Result.fail(
          OperationFailure.InvalidElementProperties({
            elementId,
            issues: [
              { path: ['kind'], detail: { code: 'element-kind-changed' } },
            ],
          }),
        );
      }
      if (!patchChanges(located.element, patch.data)) {
        return Result.succeed(model);
      }
      const patched = patchedElement(located.element, patch.data);
      const next = elementSchema.safeParse(patched);
      if (!next.success) {
        return Result.fail(
          OperationFailure.InvalidElementProperties({
            elementId,
            issues: toParseIssues(next.error.issues, patched),
          }),
        );
      }
      const failure = invalidRelationships(
        next.data,
        elementsById(model.elements),
        references,
      );
      return failure === undefined
        ? Result.succeed(withElement(model, next.data))
        : Result.fail(failure);
    },
  );
}

const relationshipFields: Readonly<
  Partial<Record<Element['kind'], readonly RelationshipField[]>>
> = {
  flow: ['trustBoundaryIds'],
  'trust-boundary': ['containedElements', 'crossingFlows'],
};

/**
 * Appends `related` to the relationship list `field` of the element
 * `elementId` names, creating the list where it is not recorded. A list that
 * already holds `related` comes back as it is, and so does the model. The
 * list is checked as {@link setElementProperties} checks it, `references`
 * included, and a field the element's kind does not hold is refused.
 */
export function addRelationship(
  model: Model,
  elementId: ElementId,
  field: RelationshipField,
  related: ElementId,
  references: ReferenceCheck = 'now',
): Result.Result<Model, SetElementPropertiesFailure> {
  return relisted(model, elementId, field, references, (ids) =>
    ids?.includes(related) === true ? undefined : [...(ids ?? []), related],
  );
}

/**
 * Takes every copy of `related` out of the relationship list `field` of the
 * element `elementId` names. Taking the last id leaves the list empty, which
 * is recorded, not cleared back to not recorded. A list that does not hold
 * `related`, or is not recorded, comes back as it is, and so does the model,
 * and a field the element's kind does not hold is refused. The ids the list
 * keeps are checked as {@link setElementProperties} checks them, `references`
 * included.
 */
export function removeRelationship(
  model: Model,
  elementId: ElementId,
  field: RelationshipField,
  related: ElementId,
  references: ReferenceCheck = 'now',
): Result.Result<Model, SetElementPropertiesFailure> {
  return relisted(model, elementId, field, references, (ids) =>
    ids?.includes(related) === true
      ? ids.filter((id) => id !== related)
      : undefined,
  );
}

function relisted(
  model: Model,
  elementId: ElementId,
  field: RelationshipField,
  references: ReferenceCheck,
  relist: (ids: readonly ElementId[] | undefined) => ElementId[] | undefined,
): Result.Result<Model, SetElementPropertiesFailure> {
  return Result.flatMap(
    locatedElement(model, elementId),
    ({ element }): Result.Result<Model, SetElementPropertiesFailure> => {
      const fields = relationshipFields[element.kind] ?? [];
      if (!fields.includes(field)) {
        return Result.fail(
          OperationFailure.InvalidElementProperties({
            elementId,
            issues: [
              {
                path: [field],
                detail:
                  fields.length === 0
                    ? {
                        code: 'value-refused',
                        parameters: { kind: 'unrecognized-keys' },
                      }
                    : {
                        code: 'value-unexpected',
                        parameters: {
                          values: fields.map((one) => JSON.stringify(one)),
                        },
                      },
              },
            ],
          }),
        );
      }
      const next = relist(relationshipList(element, field));
      return next === undefined
        ? Result.succeed(model)
        : setElementProperties(
            model,
            elementId,
            relationshipPatch(field, next),
            references,
          );
    },
  );
}

function relationshipPatch(
  field: RelationshipField,
  ids: ElementId[],
): ElementProperties {
  if (field === 'trustBoundaryIds') {
    return { kind: 'flow', trustBoundaryIds: ids };
  }
  return field === 'containedElements'
    ? { kind: 'trust-boundary', containedElements: ids }
    : { kind: 'trust-boundary', crossingFlows: ids };
}

function withAccentOn(
  model: Model,
  diagramId: DiagramId,
  elementId: ElementId,
  accent: Accent | undefined,
): Result.Result<Model, SetAccentFailure> {
  return Result.map(
    locatedDrawn(model, diagramId, elementId),
    ({ diagramIndex, drawn }) =>
      drawn.accent === accent
        ? model
        : withPlacement(
            model,
            diagramIndex,
            accented(placementOf(drawn), accent),
          ),
  );
}

function accented(placement: Placement, accent: Accent | undefined): Placement {
  if (accent !== undefined) {
    return { ...placement, accent };
  }
  const cleared = { ...placement };
  delete cleared.accent;
  return cleared;
}

function detached(endpoint: FlowEndpoint, elementId: ElementId): FlowEndpoint {
  return endpoint.kind === 'attached' && endpoint.element === elementId
    ? { kind: 'free' }
    : endpoint;
}

function refusedCharacter(
  elementId: ElementId,
  text: string,
): Extract<OperationFailure, { _tag: 'RefusedCharacter' }> | undefined {
  const at = firstRefusedCharacter(text);
  return at === undefined
    ? undefined
    : OperationFailure.RefusedCharacter({ elementId, at });
}

function patchChanges(held: Element, patch: ElementProperties): boolean {
  const previous = new Map<string, unknown>(Object.entries(held));
  return Object.entries(patch).some(([key, value]) => {
    const current = previous.get(key);
    return Array.isArray(value) && Array.isArray(current)
      ? !sameItems<unknown>(value, current)
      : value !== current;
  });
}

function patchedElement(held: Element, patch: ElementProperties): object {
  const candidate = { ...held, ...patch };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      Reflect.deleteProperty(candidate, key);
    }
  }
  return candidate;
}
