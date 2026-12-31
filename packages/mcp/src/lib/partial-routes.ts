import {
  boxesInTheWay,
  edgePoints,
  layoutDiagram,
  routeFlows,
  type CanvasEdge,
} from '@saerskriven/canvas';
import {
  setFlowRoutes,
  type Diagram,
  type ElementId,
  type FlowRouteFailure,
  type Model,
  type Point,
} from '@saerskriven/model';
import { Result } from 'effect';

/**
 * `placed` with the flows of `diagram` routed that a layout of part of it
 * concerns, `before` being the diagram that layout started from. Those are the
 * flows with an end on an element the layout moved, the flows a moved box or
 * one of `named` stands in the way of, and those with an end on an element of
 * `named` that do not run at right angles or run through a box. A flow whose
 * line runs through a box that did not move is left as it was where routing it
 * finds no way round. A flow that shares a side with one of them, and would be
 * drawn with its end pushed along it or let back, is routed with them. Every
 * other flow keeps its sides and bends, so a layout that moves nothing on a
 * drawing already routed changes nothing.
 */
export function routedAround(
  before: Diagram,
  placed: Model,
  diagram: Diagram,
  named: ReadonlySet<ElementId>,
): Result.Result<Model, FlowRouteFailure> {
  const moved = movedBy(before, diagram);
  const { nodes, edges } = layoutDiagram(diagram, placed);
  const due = edges.filter((edge) => {
    const on = endsOf(edge);
    return (
      on.some((end) => moved.has(end)) ||
      (on.some((end) => named.has(end)) && !atRightAngles(edgePoints(edge))) ||
      boxesInTheWay(edge, nodes).some((id) => moved.has(id))
    );
  });
  const blocked = edges.filter(
    (edge) =>
      !due.includes(edge) &&
      boxesInTheWay(edge, nodes).some(
        (id) => named.has(id) || endsOf(edge).some((end) => named.has(end)),
      ),
  );
  return routedWhereOpen(
    placed,
    diagram,
    due.map(({ id }) => id),
    blocked.map(({ id }) => id),
    drawnRoutes(before, placed),
  );
}

/** The flows `due` routed, with those of `blocked` that a route takes clear of every box. */
function routedWhereOpen(
  model: Model,
  diagram: Diagram,
  due: readonly ElementId[],
  blocked: readonly ElementId[],
  before: ReadonlyMap<ElementId, readonly Point[]>,
): Result.Result<Model, FlowRouteFailure> {
  return Result.flatMap(
    routedWithNeighbours(model, diagram, new Set([...due, ...blocked]), before),
    (routed): Result.Result<Model, FlowRouteFailure> => {
      const drawn = routed.diagrams.find(({ id }) => id === diagram.id);
      const { nodes, edges } = layoutDiagram(drawn ?? diagram, routed);
      const still = new Set(
        edges
          .filter((edge) => boxesInTheWay(edge, nodes).length > 0)
          .map(({ id }) => id),
      );
      const open = blocked.filter((id) => !still.has(id));
      return open.length === blocked.length
        ? Result.succeed(routed)
        : routedWhereOpen(model, diagram, due, open, before);
    },
  );
}

function endsOf({
  sourceElement,
  targetElement,
}: CanvasEdge): readonly ElementId[] {
  return [sourceElement, targetElement].filter((end) => end !== undefined);
}

function routedWithNeighbours(
  model: Model,
  diagram: Diagram,
  flows: ReadonlySet<ElementId>,
  before: ReadonlyMap<ElementId, readonly Point[]>,
): Result.Result<Model, FlowRouteFailure> {
  return Result.flatMap(
    setFlowRoutes(model, diagram.id, routeFlows(diagram, model, flows)),
    (routed): Result.Result<Model, FlowRouteFailure> => {
      const drawn = routed.diagrams.find(({ id }) => id === diagram.id);
      const pushed =
        drawn === undefined ? [] : pushedAside(routed, drawn, flows, before);
      return pushed.length === 0
        ? Result.succeed(routed)
        : routedWithNeighbours(
            model,
            diagram,
            new Set([...flows, ...pushed]),
            before,
          );
    },
  );
}

/**
 * The flows outside `flows` that are drawn elsewhere than they were in
 * `before`, or than they would be without `flows`.
 */
function pushedAside(
  model: Model,
  diagram: Diagram,
  flows: ReadonlySet<ElementId>,
  before: ReadonlyMap<ElementId, readonly Point[]>,
): readonly ElementId[] {
  const alone = drawnRoutes(
    {
      ...diagram,
      placements: diagram.placements.filter(
        ({ element }) => !flows.has(element),
      ),
    },
    model,
  );
  return [...drawnRoutes(diagram, model)].flatMap(([id, route]) =>
    !flows.has(id) &&
    [alone, before].some((routes) => {
      const other = routes.get(id);
      return other !== undefined && !sameRoute(route, other);
    })
      ? [id]
      : [],
  );
}

function drawnRoutes(
  diagram: Diagram,
  model: Model,
): ReadonlyMap<ElementId, readonly Point[]> {
  return new Map(
    layoutDiagram(diagram, model).edges.map((edge) => [
      edge.id,
      edgePoints(edge),
    ]),
  );
}

function sameRoute(one: readonly Point[], other: readonly Point[]): boolean {
  return (
    one.length === other.length &&
    one.every(
      (point, at) => near(point.x, other[at].x) && near(point.y, other[at].y),
    )
  );
}

function atRightAngles(route: readonly Point[]): boolean {
  return route
    .slice(1)
    .every(
      (point, at) => near(point.x, route[at].x) || near(point.y, route[at].y),
    );
}

const drawnApart = 0.01;

function near(one: number, other: number): boolean {
  return Math.abs(one - other) < drawnApart;
}

/** The elements `after` places elsewhere than `before` did. */
function movedBy(before: Diagram, after: Diagram): ReadonlySet<ElementId> {
  const held = new Set(before.placements);
  return new Set(
    after.placements
      .filter((placement) => !held.has(placement))
      .map(({ element }) => element),
  );
}
