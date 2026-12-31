import {
  edgePoints,
  gridSpacing,
  layoutDiagram,
  lineEntersBox,
  nodeBox,
  type CanvasLayout,
} from '@saerskriven/canvas';
import {
  drawnElements,
  geometryLimits,
  setBoundaryShape,
  type Diagram,
  type ElementId,
  type Model,
  type Point,
} from '@saerskriven/model';
import { Result } from 'effect';
import {
  curveLine,
  drawnCrossingsOn,
  type DrawnCrossings,
} from './boundary-reach.js';

const curveMargin = gridSpacing * 2;

const mostSlant = 0.25;

/** The flows across each curve boundary a layout is to keep crossing it, and no others, and the flows left out of the count. */
export type KeptCrossings = {
  readonly curves: DrawnCrossings['curves'];
  readonly uncounted: ReadonlySet<ElementId>;
};

/** How many of the flows `kept` names a drawing no longer has across their curve, and how many it has across one that did not cross it. */
export function crossingChange(
  curves: DrawnCrossings['curves'],
  kept: KeptCrossings,
): { readonly lost: number; readonly gained: number } {
  const counted = (flow: ElementId): boolean => !kept.uncounted.has(flow);
  const missing = (
    from: DrawnCrossings['curves'],
    other: DrawnCrossings['curves'],
  ): number =>
    [...from].flatMap(([curve, flows]) =>
      [...flows].filter(
        (flow) => counted(flow) && other.get(curve)?.has(flow) !== true,
      ),
    ).length;
  return {
    lost: missing(kept.curves, curves),
    gained: missing(curves, kept.curves),
  };
}

/**
 * `model` with each curve boundary of `diagram` drawn as long as the rest of
 * the drawing: its points are spread or drawn together along its length, from
 * a little before the first box or flow to a little past the last, and keep
 * their place across it. A slanted curve, which would lean another way, stays
 * as it is, and so does any where the new line would run
 * through a box the old one missed, or lose more of the flows `kept` has
 * across it, or as many and gain more others.
 */
export function withFittedCurves(
  model: Model,
  diagram: Diagram,
  kept: KeptCrossings,
): Model {
  return curvesOn(model, diagram).reduce((fitted, { id, waypoints }) => {
    const drawn = fitted.diagrams.find((one) => one.id === diagram.id);
    return drawn === undefined
      ? fitted
      : withFittedCurve(fitted, drawn, id, waypoints, kept);
  }, model);
}

function curvesOn(
  model: Model,
  diagram: Diagram,
): { readonly id: ElementId; readonly waypoints: readonly Point[] }[] {
  return drawnElements(model, diagram).flatMap((element) =>
    element.kind === 'trust-boundary' && element.shape.kind === 'curve'
      ? [{ id: element.id, waypoints: element.shape.waypoints }]
      : [],
  );
}

function withFittedCurve(
  model: Model,
  diagram: Diagram,
  curve: ElementId,
  waypoints: readonly Point[],
  kept: KeptCrossings,
): Model {
  const layout = layoutDiagram(diagram, model);
  const points = fittedPoints(layout, waypoints);
  if (points === undefined) {
    return model;
  }
  const redrawn = Result.getOrElse(
    setBoundaryShape(model, diagram.id, curve, {
      kind: 'curve',
      waypoints: points,
    }),
    () => model,
  );
  const after = layoutDiagram(
    redrawn.diagrams.find(({ id }) => id === diagram.id) ?? diagram,
    redrawn,
  );
  const met = runThrough(layout, curve);
  const before = crossingChange(drawnCrossingsOn(layout).curves, kept);
  const now = crossingChange(drawnCrossingsOn(after).curves, kept);
  return (now.lost - before.lost || now.gained - before.gained) <= 0 &&
    [...runThrough(after, curve)].every((id) => met.has(id))
    ? redrawn
    : model;
}

function spanOf(values: readonly number[]): readonly [number, number] {
  return [Math.min(...values), Math.max(...values)];
}

function fittedPoints(
  layout: CanvasLayout,
  waypoints: readonly Point[],
): Point[] | undefined {
  const [left, right] = spanOf(waypoints.map(({ x }) => x));
  const [top, bottom] = spanOf(waypoints.map(({ y }) => y));
  const axis = bottom - top >= right - left ? 'y' : 'x';
  const [start, end] = axis === 'y' ? [top, bottom] : [left, right];
  const reached = [
    ...layout.nodes
      .filter(({ kind }) => kind !== 'boundary-curve')
      .flatMap((node) => {
        const { minX, minY, maxX, maxY } = nodeBox(node);
        return axis === 'y' ? [minY, maxY] : [minX, maxX];
      }),
    ...layout.edges.flatMap((edge) =>
      edgePoints(edge).map((point) => point[axis]),
    ),
  ];
  if (
    reached.length === 0 ||
    start === end ||
    Math.min(bottom - top, right - left) > (end - start) * mostSlant
  ) {
    return undefined;
  }
  const [first, last] = spanOf(reached);
  const from = Math.floor(first - curveMargin);
  const reach = Math.ceil(last + curveMargin) - from;
  if (Math.max(-from, from + reach) > geometryLimits.bound) {
    return undefined;
  }
  return waypoints.map((point) => ({
    ...point,
    [axis]: Math.round(from + ((point[axis] - start) / (end - start)) * reach),
  }));
}

function runThrough(
  layout: CanvasLayout,
  curve: ElementId,
): ReadonlySet<ElementId> {
  const drawn = layout.nodes.find(({ id }) => id === curve);
  const line = drawn?.kind === 'boundary-curve' ? curveLine(drawn) : [];
  return new Set(
    layout.nodes
      .filter(
        (node) =>
          node.kind !== 'boundary-curve' && lineEntersBox(line, nodeBox(node)),
      )
      .map(({ id }) => id),
  );
}
