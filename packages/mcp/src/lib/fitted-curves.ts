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
  setBoundaryShape,
  type Diagram,
  type ElementId,
  type Model,
  type Point,
} from '@saerskriven/model';
import { Result } from 'effect';
import { boundaryReachOn, curveLine } from './boundary-reach.js';

const curveMargin = gridSpacing * 2;

/** The flows that cross each curve boundary of a drawing, by the boundary's id. */
export type CurveCrossings = ReadonlyMap<ElementId, ReadonlySet<ElementId>>;

/** The flows that cross each curve boundary of `diagram` as it is drawn. */
export function curveCrossings(model: Model, diagram: Diagram): CurveCrossings {
  const curves = curvesOn(model, diagram);
  if (curves.length === 0) {
    return new Map();
  }
  const reach = boundaryReachOn(diagram, model, layoutDiagram(diagram, model));
  return new Map(
    curves.map(({ id }) => [
      id,
      new Set(reach.find(({ boundary }) => boundary === id)?.crosses ?? []),
    ]),
  );
}

/**
 * `model` with each curve boundary of `diagram` drawn as long as the rest of
 * the drawing: its points are spread or drawn together along its length, from
 * a little before the first box or flow to a little past the last, and keep
 * their place across it. A curve stays as it is where the new line would cross
 * other flows than `crossed` says it did before the drawing was laid out, or
 * run through a box the old line missed.
 */
export function withFittedCurves(
  model: Model,
  diagram: Diagram,
  crossed: CurveCrossings,
): Model {
  return curvesOn(model, diagram).reduce((fitted, { id, waypoints }) => {
    const drawn = fitted.diagrams.find((one) => one.id === diagram.id);
    return drawn === undefined
      ? fitted
      : withFittedCurve(fitted, drawn, id, waypoints, crossed.get(id));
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
  crossed: ReadonlySet<ElementId> = new Set(),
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
  const after = redrawn.diagrams.find(({ id }) => id === diagram.id) ?? diagram;
  const met = runThrough(layout, curve);
  const crosses = curveCrossings(redrawn, after).get(curve) ?? new Set();
  return crosses.size === crossed.size &&
    [...crosses].every((id) => crossed.has(id)) &&
    [...runThrough(layoutDiagram(after, redrawn), curve)].every((id) =>
      met.has(id),
    )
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
  if (reached.length === 0 || start === end) {
    return undefined;
  }
  const [first, last] = spanOf(reached);
  const from = Math.floor(first - curveMargin);
  const reach = Math.ceil(last + curveMargin) - from;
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
