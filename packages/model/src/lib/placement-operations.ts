import { Result } from 'effect';
import {
  diagramIndexOf,
  locatedDiagram,
  locatedDrawn,
  locatedElement,
  withDiagram,
  type UndrawnElementFailure,
  type UnknownDiagramFailure,
  type UnknownElementFailure,
} from './diagram-edits.js';
import { storedPoint, storedSize, type Decimals } from './decimals.js';
import {
  diagramsOf,
  drawnElement,
  drawnElementOn,
  placementOf,
  placementOn,
} from './drawing.js';
import type { DrawnElement } from './drawn-elements.js';
import { anchorPoint, samePoint, storedElement } from './element-geometry.js';
import type { FlowEndpoint } from './elements.js';
import type { Point, Size } from './geometry.js';
import type { DiagramId, ElementId } from './ids.js';
import { OperationFailure } from './operation-failures.js';
import type { Model } from './parse.js';
import { withPlacedEnds } from './placed-ends.js';
import type { PlacedFlowEnd, Placement } from './placements.js';
import { elementIdsIn } from './references.js';

/** The failures {@link placeElement} can produce. */
export type PlaceElementFailure =
  | UnknownDiagramFailure
  | UnknownElementFailure
  | Extract<
      OperationFailure,
      { _tag: 'ElementAlreadyOnDiagram' | 'InvalidPlacement' }
    >;

/** The failures {@link setElementBoxes} can produce. */
export type ElementBoxFailure =
  | UndrawnElementFailure
  | Extract<OperationFailure, { _tag: 'NotBoxElement' }>;

/** The failures {@link elementsToPlace} can produce. */
export type ElementsToPlaceFailure =
  | ElementBoxFailure
  | Extract<OperationFailure, { _tag: 'NotTrustBoundaryElement' }>;

/** The elements a layout is to draw inside one box boundary. */
export type Containment = {
  readonly boundary: ElementId;
  readonly elements: readonly ElementId[];
};

/**
 * Where an element drawn as a box sits on one diagram, and how large it is
 * drawn there: an actor, process, store or note, or a box boundary.
 */
export type ElementBox = {
  readonly position: Point;
  readonly size: Size;
};

/** The failures {@link unplaceElement} can produce. */
export type UnplaceElementFailure =
  | UndrawnElementFailure
  | Extract<OperationFailure, { _tag: 'LastPlacement' }>;

/**
 * Places the element `placement` names, which the model already holds, last
 * on the diagram `diagramId` names, with the geometry and accent the
 * placement holds, stored at `decimals`. The element keeps its facts and its
 * threats, so it is the same element on every diagram it is on, and a flow on
 * that diagram whose end was drawn away from it attaches to it there. Refuses
 * an element the diagram already places, geometry its kind does not take,
 * and a flow end the diagram cannot draw: one attached to an element the
 * diagram places holds no position, and every other end holds one.
 */
export function placeElement(
  model: Model,
  diagramId: DiagramId,
  placement: Placement,
  decimals?: Decimals,
): Result.Result<Model, PlaceElementFailure> {
  const elementId = placement.element;
  return Result.flatMap(diagramIndexOf(model, diagramId), (diagramIndex) =>
    Result.flatMap(
      locatedElement(model, elementId),
      ({ element }): Result.Result<Model, PlaceElementFailure> => {
        const placed = elementIdsIn(model.diagrams[diagramIndex]);
        if (placed.has(elementId)) {
          return Result.fail(
            OperationFailure.ElementAlreadyOnDiagram({ elementId, diagramId }),
          );
        }
        const drawn = drawnElement(element, placement);
        if (drawn === undefined || !drawableEnds(drawn, placed)) {
          return Result.fail(
            OperationFailure.InvalidPlacement({ elementId, diagramId }),
          );
        }
        const stored = placementOf(storedElement(drawn, decimals));
        return Result.succeed(
          withPlacedEnds(
            model,
            withDiagram(model, diagramIndex, (diagram) => ({
              ...diagram,
              placements: [...diagram.placements, stored],
            })),
          ),
        );
      },
    ),
  );
}

/**
 * The placement that draws the element `elementId` names on the diagram
 * `diagramId` names as the first other diagram placing it does, its accent
 * included, for {@link placeElement} to add. A flow end attached to an element
 * `diagramId` places attaches to it there, pinned to the side it had, and an
 * end attached to one it does not place is drawn where the other diagram drew
 * it, at its element's anchor. Undefined where no other diagram places the
 * element, or the model does not hold it.
 */
export function placementAsElsewhere(
  model: Model,
  diagramId: DiagramId,
  elementId: ElementId,
): Placement | undefined {
  const from = diagramsOf(model, elementId).find(({ id }) => id !== diagramId);
  const placement =
    from === undefined ? undefined : placementOn(from, elementId);
  const flow = model.elements.find(({ id }) => id === elementId);
  if (
    from === undefined ||
    placement === undefined ||
    flow?.kind !== 'flow' ||
    !('waypoints' in placement)
  ) {
    return placement;
  }
  const placed = new Set<string>(
    model.diagrams
      .find(({ id }) => id === diagramId)
      ?.placements.map(({ element }) => element),
  );
  const drawn = (end: FlowEndpoint, held: PlacedFlowEnd): PlacedFlowEnd => {
    if (end.kind === 'attached' && placed.has(end.element)) {
      return held.position === undefined ? held : {};
    }
    const other =
      end.kind === 'attached' && held.position === undefined
        ? drawnElementOn(model, from, end.element)
        : undefined;
    return other === undefined ? held : { position: anchorPoint(other) };
  };
  return {
    ...placement,
    source: drawn(flow.source, placement.source),
    target: drawn(flow.target, placement.target),
  };
}

/**
 * Takes the element `elementId` names off the diagram `diagramId` names. The
 * element stays in the model with its threats and its other placements, so
 * nothing is culled. A flow on that diagram attached to it stays attached,
 * its end drawn away at the element's anchor there, stored at `decimals`.
 * Refuses the element's last placement, which only removing the element
 * takes away.
 */
export function unplaceElement(
  model: Model,
  diagramId: DiagramId,
  elementId: ElementId,
  decimals?: Decimals,
): Result.Result<Model, UnplaceElementFailure> {
  return Result.flatMap(
    locatedDrawn(model, diagramId, elementId),
    ({ diagramIndex }): Result.Result<Model, UnplaceElementFailure> =>
      diagramsOf(model, elementId).length === 1
        ? Result.fail(OperationFailure.LastPlacement({ elementId, diagramId }))
        : Result.succeed(
            withPlacedEnds(
              model,
              withDiagram(model, diagramIndex, (diagram) => ({
                ...diagram,
                placements: diagram.placements.filter(
                  (held) => held.element !== elementId,
                ),
              })),
              decimals,
            ),
          ),
  );
}

function drawableEnds(
  drawn: DrawnElement,
  placed: ReadonlySet<string>,
): boolean {
  return (
    drawn.kind !== 'flow' ||
    [drawn.source, drawn.target].every((end) =>
      end.kind === 'free'
        ? true
        : placed.has(end.element) === (end.kind === 'attached'),
    )
  );
}

/**
 * Gives each element `boxes` names the position and size it names on the
 * diagram `diagramId` names, each stored at `decimals`: an actor, process,
 * store or note, or a box boundary's shape. Every flow end attached to a moved
 * element follows it, and everything else, the bends of every flow, the ends
 * drawn at a position, and every element `boxes` leaves out, keeps what it
 * has. Preserves the model where every element already has its box. Refuses
 * an element that diagram does not draw, and a flow or a boundary drawn as a
 * curve, which have no box.
 */
export function setElementBoxes(
  model: Model,
  diagramId: DiagramId,
  boxes: ReadonlyMap<ElementId, ElementBox>,
  decimals?: Decimals,
): Result.Result<Model, ElementBoxFailure> {
  return [...boxes].reduce<Result.Result<Model, ElementBoxFailure>>(
    (outcome, [elementId, box]) =>
      Result.flatMap(outcome, (current) =>
        Result.flatMap(
          locatedDrawn(current, diagramId, elementId),
          ({
            diagramIndex,
            drawn,
          }): Result.Result<Model, ElementBoxFailure> => {
            const next = boxed(drawn, {
              position: storedPoint(box.position, decimals),
              size: storedSize(box.size, decimals),
            });
            if (next === undefined) {
              return Result.fail(
                OperationFailure.NotBoxElement({ elementId, diagramId }),
              );
            }
            return Result.succeed(
              next === drawn
                ? current
                : withDiagram(current, diagramIndex, (diagram) => ({
                    ...diagram,
                    placements: diagram.placements.map((placement) =>
                      placement.element === elementId
                        ? placementOf(next)
                        : placement,
                    ),
                  })),
            );
          },
        ),
      ),
    Result.succeed(model),
  );
}

/**
 * The elements a layout of the diagram `diagramId` names may move, those it
 * keeps where they are, and those each box boundary is to hold, as
 * `elements`, `pinned` and `contain` name them: `elements` undefined where it
 * is not given, and a boundary `contain` names more than once holding all it
 * is named with. Refuses an unknown diagram, an id that diagram does not
 * draw, an element it does not draw as a box, a flow or a boundary drawn as a
 * curve, and a boundary of `contain` that is no trust boundary.
 */
export function elementsToPlace(
  model: Model,
  diagramId: DiagramId,
  named: {
    readonly elements?: readonly ElementId[] | undefined;
    readonly pinned?: readonly ElementId[] | undefined;
    readonly contain?: readonly Containment[] | undefined;
  },
): Result.Result<
  {
    readonly elements: ReadonlySet<ElementId> | undefined;
    readonly pinned: ReadonlySet<ElementId>;
    readonly contain: ReadonlyMap<ElementId, ReadonlySet<ElementId>>;
  },
  ElementsToPlaceFailure
> {
  return Result.flatMap(locatedDiagram(model, diagramId), () => {
    const contain = named.contain ?? [];
    const boundaries = new Set(contain.map(({ boundary }) => boundary));
    const refused = [
      ...(named.elements ?? []),
      ...(named.pinned ?? []),
      ...contain.flatMap(({ boundary, elements }) => [boundary, ...elements]),
    ]
      .map((elementId) =>
        Result.flatMap(
          locatedDrawn(model, diagramId, elementId),
          ({ drawn }): Result.Result<ElementId, ElementsToPlaceFailure> => {
            if (boundaries.has(elementId) && drawn.kind !== 'trust-boundary') {
              return Result.fail(
                OperationFailure.NotTrustBoundaryElement({ elementId }),
              );
            }
            return boxOf(drawn) === undefined
              ? Result.fail(
                  OperationFailure.NotBoxElement({ elementId, diagramId }),
                )
              : Result.succeed(elementId);
          },
        ),
      )
      .find(Result.isFailure);
    return refused === undefined
      ? Result.succeed({
          elements:
            named.elements === undefined ? undefined : new Set(named.elements),
          pinned: new Set(named.pinned ?? []),
          contain: new Map(
            [...boundaries].map((id) => [
              id,
              new Set(
                contain.flatMap(({ boundary, elements }) =>
                  boundary === id ? elements : [],
                ),
              ),
            ]),
          ),
        })
      : Result.fail(refused.failure);
  });
}

function boxOf(drawn: DrawnElement): ElementBox | undefined {
  if (drawn.kind === 'flow') {
    return undefined;
  }
  if (drawn.kind === 'trust-boundary') {
    return drawn.shape.kind === 'box' ? drawn.shape : undefined;
  }
  return drawn;
}

function boxed(drawn: DrawnElement, box: ElementBox): DrawnElement | undefined {
  const held = boxOf(drawn);
  if (held === undefined) {
    return undefined;
  }
  if (
    samePoint(held.position, box.position) &&
    held.size.width === box.size.width &&
    held.size.height === box.size.height
  ) {
    return drawn;
  }
  if (drawn.kind === 'trust-boundary') {
    return {
      ...drawn,
      shape: { kind: 'box', position: box.position, size: box.size },
    };
  }
  return drawn.kind === 'flow'
    ? undefined
    : { ...drawn, position: box.position, size: box.size };
}
