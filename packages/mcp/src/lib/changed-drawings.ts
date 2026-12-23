import {
  layoutDiagram,
  type CanvasEdge,
  type CanvasNode,
} from '@saerskriven/canvas';
import {
  diagramIdSchema,
  type Diagram,
  type ElementId,
  type Model,
} from '@saerskriven/model';
import { z } from 'zod';
import { problemsOf } from './coverage.js';
import { drawingChecks } from './drawing-checks.js';

/** One diagram a batch redrew, with how many drawing problems it has since. */
export const changedDrawingSchema = z.object({
  diagram: diagramIdSchema,
  problems: z.int().nonnegative(),
});

/** One diagram a batch redrew. */
export type ChangedDrawing = z.infer<typeof changedDrawingSchema>;

/**
 * The diagrams `after` draws otherwise than `before` did, each with the
 * problems {@link drawingChecks} finds on it now. What counts is what the
 * checks read: where the layout puts each element, line and label, the names
 * and texts it shows, and which of its elements a box lists as contained. So
 * an open threat on a flow counts, since its badge widens the flow's label,
 * and paint does not: an accent, a mark for out of scope, or a badge on an
 * element. An empty diagram is not one either.
 */
export function changedDrawings(
  before: Model,
  after: Model,
): readonly ChangedDrawing[] {
  const drawn = new Map(
    before.diagrams.map((diagram) => [diagram.id, shownOn(diagram, before)]),
  );
  const changed = after.diagrams.filter(
    (diagram) =>
      diagram.placements.length > 0 &&
      drawn.get(diagram.id) !== shownOn(diagram, after),
  );
  const problems = problemsOf(drawingChecks({ ...after, diagrams: changed }));
  return changed.map(({ id }) => ({
    diagram: id,
    problems: problems.filter(({ entry }) => entry.diagram === id).length,
  }));
}

function shownOn(diagram: Diagram, model: Model): string {
  const { nodes, edges, unplaced } = layoutDiagram(diagram, model);
  const drawn = new Set([...nodes, ...edges].map(({ id }) => id));
  const boxes = new Set(
    nodes.filter(({ kind }) => kind === 'boundary-box').map(({ id }) => id),
  );
  return JSON.stringify([
    nodes.map(unpainted),
    edges.map(unpainted),
    unplaced,
    model.elements.flatMap((element) =>
      element.kind === 'trust-boundary' && boxes.has(element.id)
        ? [[element.id, containedIn(element.containedElements, drawn)]]
        : [],
    ),
  ]);
}

function unpainted({
  accent: _accent,
  outOfScope: _outOfScope,
  badge: _badge,
  ...shown
}: CanvasNode | CanvasEdge): object {
  return shown;
}

function containedIn(
  contained: readonly ElementId[] | undefined,
  drawn: ReadonlySet<ElementId>,
): readonly ElementId[] {
  const ids = [...new Set(contained)].filter((id) => drawn.has(id));
  ids.sort();
  return ids;
}
