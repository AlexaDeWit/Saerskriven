import {
  diagramIdSchema,
  elementsById,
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
 * problems {@link drawingChecks} finds on it now. An accent moves nothing, so
 * a change of accents alone is not one, and neither is an empty diagram. The
 * elements of the diagram that a box lists as contained count, since the
 * checks hold the drawing to that list.
 */
export function changedDrawings(
  before: Model,
  after: Model,
): readonly ChangedDrawing[] {
  const drawn = drawings(before);
  const changed = [...drawings(after)].filter(
    ([id, { shown }]) => drawn.get(id)?.shown !== shown,
  );
  const problems = problemsOf(
    drawingChecks({
      ...after,
      diagrams: changed.map(([, { diagram }]) => diagram),
    }),
  );
  return changed.map(([id]) => ({
    diagram: id,
    problems: problems.filter(({ entry }) => entry.diagram === id).length,
  }));
}

function drawings(
  model: Model,
): ReadonlyMap<
  Diagram['id'],
  { readonly diagram: Diagram; readonly shown: string }
> {
  const elements = elementsById(model.elements);
  return new Map(
    model.diagrams
      .filter(({ placements }) => placements.length > 0)
      .map((diagram) => [
        diagram.id,
        {
          diagram,
          shown: JSON.stringify(
            diagram.placements.map(({ accent: _accent, ...placement }) => [
              placement,
              shownFacts(placement.element, elements, drawnOn(diagram)),
            ]),
          ),
        },
      ]),
  );
}

function drawnOn({ placements }: Diagram): ReadonlySet<ElementId> {
  return new Set(placements.map(({ element }) => element));
}

function shownFacts(
  id: ElementId,
  elements: ReadonlyMap<ElementId, Model['elements'][number]>,
  drawn: ReadonlySet<ElementId>,
): unknown {
  const element = elements.get(id);
  switch (element?.kind) {
    case 'flow':
      return [
        element.name,
        element.bidirectional,
        ...[element.source, element.target].map((end) => [
          end,
          end.kind === 'attached' ? elements.get(end.element)?.name : undefined,
        ]),
      ];
    case 'trust-boundary':
      return [
        element.name,
        (element.containedElements ?? []).filter((held) => drawn.has(held)),
      ];
    case 'text':
      return [element.name, element.text];
    case 'actor':
    case 'process':
    case 'store':
    case undefined:
    default:
      return element?.name;
  }
}
