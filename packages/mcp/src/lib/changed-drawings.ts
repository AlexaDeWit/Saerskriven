import {
  layoutDiagram,
  type CanvasEdge,
  type CanvasNode,
} from '@saerskriven/canvas';
import {
  diagramIdSchema,
  elementsById,
  type Diagram,
  type Element,
  type ElementId,
  type Model,
} from '@saerskriven/model';
import { z } from 'zod';
import { shownName } from './element-rows.js';
import { drawingChecks, problemsOf, problemText } from './drawing-checks.js';

const listedProblems = 5;

/** One diagram a batch redrew, with how many drawing problems it has since and the first of them. */
export const changedDrawingSchema = z.object({
  diagram: diagramIdSchema,
  problems: z.int().nonnegative(),
  first: z
    .array(z.string())
    .optional()
    .describe(
      `The first ${String(listedProblems)} of them, where it has any, and where to read any more.`,
    ),
});

/** One diagram a batch redrew. */
export type ChangedDrawing = z.infer<typeof changedDrawingSchema>;

/**
 * The diagrams `after` draws otherwise than `before` did, each with the
 * problems {@link drawingChecks} finds on it now. What counts is what the
 * checks read: where the layout puts each element, line and label, the names
 * and texts it shows, and which of its elements a box lists as contained. A
 * badge counts only where it widens a flow's label or pushes a label aside,
 * and an accent, an out-of-scope mark or a pinned side only where something
 * moves with it. An empty diagram is not one either.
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
  const elements = elementsById(after.elements);
  const byId: ReadonlyMap<string, Element> = elements;
  const named = (id: string): string | undefined => {
    const element = byId.get(id);
    return element === undefined ? undefined : shownName(element, elements);
  };
  return changed.map(({ id }) => {
    const on = problems.flatMap((problem) =>
      problem.entry.diagram === id ? [problemText(problem, named)] : [],
    );
    return {
      diagram: id,
      problems: on.length,
      ...(on.length === 0 ? {} : { first: firstOf(on) }),
    };
  });
}

function firstOf(problems: readonly string[]): string[] {
  const more = problems.length - listedProblems;
  return [
    ...problems.slice(0, listedProblems),
    ...(more > 0
      ? [
          `and ${String(more)} more, which saer_report \`coverage\` with section \`drawing\` lists`,
        ]
      : []),
  ];
}

function shownOn(diagram: Diagram, model: Model): string {
  const { nodes, edges, unplaced } = layoutDiagram(diagram, model);
  const drawn = new Set([...nodes, ...edges].map(({ id }) => id));
  const boxes = new Set(
    nodes.filter(({ kind }) => kind === 'boundary-box').map(({ id }) => id),
  );
  return JSON.stringify([
    nodes.map(drawnNode),
    edges.map(drawnFlow),
    unplaced,
    model.elements.flatMap((element) =>
      element.kind === 'trust-boundary' && boxes.has(element.id)
        ? [[element.id, containedIn(element.containedElements, drawn)]]
        : [],
    ),
  ]);
}

function drawnNode(node: CanvasNode): object {
  const {
    accent: _accent,
    outOfScope: _outOfScope,
    badge: _badge,
    ...shown
  } = node;
  return node.kind === 'text' ? { ...shown, name: undefined } : shown;
}

function drawnFlow({
  accent: _accent,
  outOfScope: _outOfScope,
  badge: _badge,
  sourcePin: _sourcePin,
  targetPin: _targetPin,
  ...shown
}: CanvasEdge): object {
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
