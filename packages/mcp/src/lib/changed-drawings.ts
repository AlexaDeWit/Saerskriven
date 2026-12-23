import {
  diagramIdSchema,
  elementsById,
  type Diagram,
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
 * a change of accents alone is not one, and neither is an empty diagram.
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
              shownFacts(elements.get(placement.element)),
            ]),
          ),
        },
      ]),
  );
}

function shownFacts(element: Model['elements'][number] | undefined): unknown {
  switch (element?.kind) {
    case 'flow':
      return [
        element.name,
        element.source,
        element.target,
        element.bidirectional,
      ];
    case 'trust-boundary':
      return [element.name, element.containedElements];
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
