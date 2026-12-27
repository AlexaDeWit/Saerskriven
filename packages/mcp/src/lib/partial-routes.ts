import { layoutDiagram, routeFlows } from '@saerskriven/canvas';
import {
  setFlowRoutes,
  type Diagram,
  type ElementId,
  type FlowRouteFailure,
  type Model,
  type Point,
} from '@saerskriven/model';
import { Result } from 'effect';
import { crosses, routeOf, type Box } from './canvas-geometry.js';

/**
 * `placed` with the flows of `diagram` routed that a layout of part of it
 * concerns, `before` being the diagram that layout started from. Those are the
 * flows with an end on an element the layout moved, the flows a moved box
 * stands in the way of, and those with an end on an element of `named` that do
 * not run at right angles yet. A flow that shares a side with one of them, and
 * would be drawn with its end pushed along it, is routed with them. Every
 * other flow keeps its sides and bends, so a layout that moves nothing on a
 * drawing already routed changes nothing.
 */
export function routedAround(
  before: Diagram,
  placed: Model,
  diagram: Diagram,
  named: ReadonlySet<ElementId>,
): Result.Result<Model, FlowRouteFailure> {
  const moved = movedBoxes(before, diagram);
  const { edges } = layoutDiagram(diagram, placed);
  const ends = new Map(
    edges.map(({ id, sourceElement, targetElement }) => [
      id,
      [sourceElement, targetElement].filter((end) => end !== undefined),
    ]),
  );
  const first = edges
    .filter((edge) => {
      const on = ends.get(edge.id) ?? [];
      const route = routeOf(edge);
      return (
        on.some((end) => moved.has(end)) ||
        (on.some((end) => named.has(end)) && !atRightAngles(route)) ||
        [...moved].some(
          ([id, box]) =>
            box !== undefined && !on.includes(id) && crosses(route, box),
        )
      );
    })
    .map(({ id }) => id);
  return routedWithNeighbours(placed, diagram, new Set(first));
}

function routedWithNeighbours(
  model: Model,
  diagram: Diagram,
  flows: ReadonlySet<ElementId>,
): Result.Result<Model, FlowRouteFailure> {
  return Result.flatMap(
    setFlowRoutes(model, diagram.id, routeFlows(diagram, model, flows)),
    (routed): Result.Result<Model, FlowRouteFailure> => {
      const drawn = routed.diagrams.find(({ id }) => id === diagram.id);
      const pushed =
        drawn === undefined ? [] : pushedAside(routed, drawn, flows);
      return pushed.length === 0
        ? Result.succeed(routed)
        : routedWithNeighbours(model, diagram, new Set([...flows, ...pushed]));
    },
  );
}

/** The flows outside `flows` that are drawn elsewhere than they would be without `flows`. */
function pushedAside(
  model: Model,
  diagram: Diagram,
  flows: ReadonlySet<ElementId>,
): readonly ElementId[] {
  const routes = (drawn: Diagram): ReadonlyMap<ElementId, readonly Point[]> =>
    new Map(
      layoutDiagram(drawn, model).edges.map((edge) => [edge.id, routeOf(edge)]),
    );
  const alone = routes({
    ...diagram,
    placements: diagram.placements.filter(({ element }) => !flows.has(element)),
  });
  return [...routes(diagram)].flatMap(([id, route]) => {
    const other = alone.get(id);
    return other === undefined || sameRoute(route, other) ? [] : [id];
  });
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

/** The elements `after` places elsewhere than `before` did, each with its box where one can stand in the way of a flow. */
function movedBoxes(
  before: Diagram,
  after: Diagram,
): ReadonlyMap<ElementId, Box | undefined> {
  const held = new Set(before.placements);
  return new Map(
    after.placements
      .filter((placement) => !held.has(placement))
      .map((placement) => [
        placement.element,
        'position' in placement ? placement : undefined,
      ]),
  );
}
