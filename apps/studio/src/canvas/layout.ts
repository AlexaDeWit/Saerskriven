import {
  boxOfPoints,
  drawnBounds,
  layoutDiagram,
  selectedBadgeAnchor,
  type CanvasBounds,
  type CanvasLayout,
  type FrameView,
} from '@saerskriven/canvas';
import type { DiagramId, ElementId, Model, Point } from '@saerskriven/model';
import type { Viewport } from '@xyflow/react';
import { activeDiagram } from '../store/selectors.js';
import type { State } from '../store/state.js';
import { fitViewport, type FitArea } from './viewport.js';

const laidOut = new WeakMap<Model, Map<DiagramId, CanvasLayout>>();

/** The layout of a model that holds no diagram to draw. */
export const emptyLayout: CanvasLayout = {
  nodes: [],
  edges: [],
  unplaced: [],
  bounds: { x: 0, y: 0, width: 0, height: 0 },
};

/**
 * The layout of the diagram on screen, cached by model identity and diagram
 * id, so a store selector reading it returns a stable snapshot.
 */
export function currentLayout(
  state: Pick<State, 'present' | 'activeDiagram'>,
): CanvasLayout {
  const diagram = activeDiagram(state);
  if (diagram === undefined) {
    return emptyLayout;
  }
  const layouts =
    laidOut.get(state.present) ?? new Map<DiagramId, CanvasLayout>();
  const cached = layouts.get(diagram.id);
  if (cached !== undefined) {
    return cached;
  }
  const layout = layoutDiagram(diagram, state.present);
  layouts.set(diagram.id, layout);
  laidOut.set(state.present, layouts);
  return layout;
}

/**
 * The drawn extent of the selected elements and flows, as `drawnBounds`
 * measures it, with each badge where a selected element draws it in `view`:
 * stepped out past the resize frame for that zoom and pointer.
 */
export function selectionBounds(
  layout: CanvasLayout,
  selection: readonly ElementId[],
  view: FrameView,
): CanvasBounds {
  const selected = new Set(selection);
  return drawnBounds(
    layout.nodes.filter((node) => selected.has(node.id)),
    layout.edges.filter((edge) => selected.has(edge.id)),
    (node) => selectedBadgeAnchor(node, view),
  );
}

/**
 * The view **Fit selection** sets: `fitViewport` of the selection's
 * {@link selectionBounds}, with each badge stepped out for the zoom the fit
 * lands on, on a coarse pointer or a fine one. The step grows as the fit
 * zooms out, which widens the bounds, so the fit is taken again at its own
 * zoom until the zoom stops falling, a few passes at most.
 */
export function fitSelectionViewport(
  layout: CanvasLayout,
  selection: readonly ElementId[],
  area: FitArea,
  coarse: boolean,
): Viewport | undefined {
  const fitAt = (zoom: number): Viewport | undefined =>
    fitViewport(selectionBounds(layout, selection, { zoom, coarse }), area);
  let zoom = 1;
  let viewport = fitAt(zoom);
  for (let pass = 0; pass < fitPasses && viewport !== undefined; pass += 1) {
    if (viewport.zoom >= zoom) {
      return viewport;
    }
    zoom = viewport.zoom;
    viewport = fitAt(zoom);
  }
  return viewport;
}

const fitPasses = 4;

/**
 * Where Position and size places the selection: the least x and the least y
 * among the selected elements' positions. Nothing while no element is selected.
 */
export function selectionPosition(
  layout: CanvasLayout,
  selection: readonly ElementId[],
): Point | undefined {
  const selected = new Set(selection);
  const box = boxOfPoints(
    layout.nodes
      .filter((node) => selected.has(node.id))
      .map((node) => node.position),
  );
  return box === undefined ? undefined : { x: box.minX, y: box.minY };
}

/** Whether `point` lies inside `bounds`, grown by `padding` on every side. */
export function insideBounds(
  point: Point,
  bounds: CanvasBounds,
  padding = 0,
): boolean {
  return (
    point.x >= bounds.x - padding &&
    point.x <= bounds.x + bounds.width + padding &&
    point.y >= bounds.y - padding &&
    point.y <= bounds.y + bounds.height + padding
  );
}
