import {
  layoutDiagram,
  sampledCurve,
  type CanvasBoundaryNode,
  type CanvasEdge,
  type CanvasLayout,
} from '@saerskriven/canvas';
import {
  placementOn,
  type Diagram,
  type ElementId,
  type Model,
  type Point,
} from '@saerskriven/model';
import {
  crosses,
  holds,
  inside,
  polylinesMeet,
  routeOf,
} from './canvas-geometry.js';

/**
 * What one trust boundary holds and what crosses it, in the order the
 * diagram draws them. A box holds the actors, processes, stores and notes
 * drawn wholly inside it, and the flows whose ends both lie inside it: an
 * end on a node counts where the box holds that node, and any other end by
 * its point. A flow crosses a box when one of its ends lies inside and the
 * other does not, or when its route runs through the box with neither end
 * inside. A curve has no inside, so it holds nothing drawn, and a flow
 * crosses it when its route meets the curve as it is drawn. The ids the file
 * lists under the boundary's `containedElements` and `crossingFlows`, and the
 * flows naming it under `trustBoundaryIds`, are added to what is drawn where
 * the diagram draws them.
 */
export type BoundaryReach = {
  readonly boundary: ElementId;
  readonly shape: 'box' | 'curve';
  readonly holds: readonly ElementId[];
  readonly crosses: readonly ElementId[];
};

/**
 * The trust boundaries `diagram` draws, each with what it holds and what
 * crosses it there. `layout` is the diagram's own, laid out here where the
 * caller has none.
 */
export function boundaryReachOn(
  diagram: Diagram,
  model: Model,
  layout: CanvasLayout = layoutDiagram(diagram, model),
): readonly BoundaryReach[] {
  const declared = declaredReach(model);
  const drawn = (id: ElementId) => placementOn(diagram, id) !== undefined;
  return layout.nodes.flatMap((node) => {
    if (node.kind !== 'boundary-box' && node.kind !== 'boundary-curve') {
      return [];
    }
    const listed = declared.get(node.id);
    const held = drawnHeld(node, layout);
    return [
      {
        boundary: node.id,
        shape: node.kind === 'boundary-box' ? 'box' : 'curve',
        holds: unique([...held, ...(listed?.holds ?? []).filter(drawn)]),
        crosses: unique([
          ...drawnCrossings(node, layout, new Set(held)),
          ...(listed?.crosses ?? []).filter(drawn),
        ]),
      },
    ];
  });
}

/**
 * What each trust boundary holds and what crosses it across `diagrams`,
 * drawn on any of them or listed in the file, keyed by the boundary's id.
 * A boundary none of `diagrams` draws is left out.
 */
export function boundaryReachAcross(
  model: Model,
  diagrams: readonly Diagram[],
): ReadonlyMap<ElementId, BoundaryReach> {
  const reach = new Map<ElementId, BoundaryReach>();
  for (const one of diagrams.flatMap((diagram) =>
    boundaryReachOn(diagram, model),
  )) {
    const held = reach.get(one.boundary);
    reach.set(
      one.boundary,
      held === undefined
        ? one
        : {
            ...held,
            holds: unique([...held.holds, ...one.holds]),
            crosses: unique([...held.crosses, ...one.crosses]),
          },
    );
  }
  return reach;
}

/**
 * What the trust boundary `boundary` holds and what crosses it, drawn on
 * any of `diagrams` that draws it, with what the file lists for it: every
 * listed id where `listed` is `'everywhere'`, and only the ids those
 * diagrams draw where it is `'drawn'`. Undefined where no trust boundary of
 * the model carries that id.
 */
export function reachOfBoundary(
  model: Model,
  boundary: ElementId,
  diagrams: readonly Diagram[],
  listed: 'everywhere' | 'drawn',
): Pick<BoundaryReach, 'holds' | 'crosses'> | undefined {
  if (
    !model.elements.some(
      ({ id, kind }) => id === boundary && kind === 'trust-boundary',
    )
  ) {
    return undefined;
  }
  const drawn = boundaryReachAcross(
    model,
    diagrams.filter((diagram) => placementOn(diagram, boundary) !== undefined),
  ).get(boundary);
  const declared =
    listed === 'everywhere' ? declaredReach(model).get(boundary) : undefined;
  return {
    holds: unique([...(drawn?.holds ?? []), ...(declared?.holds ?? [])]),
    crosses: unique([...(drawn?.crosses ?? []), ...(declared?.crosses ?? [])]),
  };
}

/**
 * What every trust boundary of the model holds and what crosses it, drawn on
 * any of `diagrams` or listed in the file, keyed by the boundary's id.
 */
export function everyBoundaryReach(
  model: Model,
  diagrams: readonly Diagram[],
): ReadonlyMap<ElementId, Pick<BoundaryReach, 'holds' | 'crosses'>> {
  const drawn = boundaryReachAcross(model, diagrams);
  const listed = declaredReach(model);
  return new Map(
    model.elements.flatMap((element) => {
      if (element.kind !== 'trust-boundary') {
        return [];
      }
      const seen = drawn.get(element.id);
      const declared = listed.get(element.id);
      return [
        [
          element.id,
          {
            holds: unique([...(seen?.holds ?? []), ...(declared?.holds ?? [])]),
            crosses: unique([
              ...(seen?.crosses ?? []),
              ...(declared?.crosses ?? []),
            ]),
          },
        ] as const,
      ];
    }),
  );
}

type Listed = {
  readonly holds: readonly ElementId[];
  readonly crosses: readonly ElementId[];
};

function declaredReach(model: Model): ReadonlyMap<ElementId, Listed> {
  const reach = new Map<ElementId, Listed>();
  for (const element of model.elements) {
    if (element.kind === 'trust-boundary') {
      const held = reach.get(element.id);
      reach.set(element.id, {
        holds: element.containedElements ?? [],
        crosses: [...(held?.crosses ?? []), ...(element.crossingFlows ?? [])],
      });
    }
  }
  for (const element of model.elements) {
    if (element.kind === 'flow') {
      for (const boundary of element.trustBoundaryIds ?? []) {
        const held = reach.get(boundary);
        reach.set(boundary, {
          holds: held?.holds ?? [],
          crosses: [...(held?.crosses ?? []), element.id],
        });
      }
    }
  }
  return reach;
}

function drawnHeld(
  boundary: CanvasBoundaryNode,
  layout: CanvasLayout,
): readonly ElementId[] {
  if (boundary.kind === 'boundary-curve') {
    return [];
  }
  const nodes = new Set(
    layout.nodes
      .filter(
        (node) =>
          node.id !== boundary.id &&
          node.kind !== 'boundary-box' &&
          node.kind !== 'boundary-curve' &&
          inside(node, boundary),
      )
      .map(({ id }) => id),
  );
  return [
    ...nodes,
    ...layout.edges
      .filter((edge) =>
        endsInside(boundary, edge, nodes, layout).every((end) => end),
      )
      .map(({ id }) => id),
  ];
}

function drawnCrossings(
  boundary: CanvasBoundaryNode,
  layout: CanvasLayout,
  held: ReadonlySet<ElementId>,
): readonly ElementId[] {
  return layout.edges
    .filter((edge) => crossing(boundary, edge, held, layout))
    .map(({ id }) => id);
}

function crossing(
  boundary: CanvasBoundaryNode,
  edge: CanvasEdge,
  held: ReadonlySet<ElementId>,
  layout: CanvasLayout,
): boolean {
  const route = routeOf(edge);
  if (boundary.kind === 'boundary-curve') {
    return polylinesMeet(route, curveOf(boundary));
  }
  const ends = endsInside(boundary, edge, held, layout);
  const within = ends.filter((end) => end).length;
  return within === 1 || (within === 0 && crosses(route, boundary));
}

function endsInside(
  boundary: CanvasBoundaryNode,
  edge: CanvasEdge,
  held: ReadonlySet<ElementId>,
  layout: CanvasLayout,
): readonly [boolean, boolean] {
  const placed = new Set(layout.nodes.map(({ id }) => id));
  const inBox = (element: ElementId | undefined, point: Point) =>
    element !== undefined && placed.has(element)
      ? held.has(element)
      : holds(boundary, point);
  return [
    inBox(edge.sourceElement, edge.source),
    inBox(edge.targetElement, edge.target),
  ];
}

function curveOf(
  boundary: Extract<CanvasBoundaryNode, { readonly kind: 'boundary-curve' }>,
): readonly Point[] {
  return sampledCurve(
    boundary.waypoints.map((point) => ({
      x: boundary.position.x + point.x,
      y: boundary.position.y + point.y,
    })),
  );
}

function unique(ids: readonly ElementId[]): readonly ElementId[] {
  return [...new Set(ids)];
}
