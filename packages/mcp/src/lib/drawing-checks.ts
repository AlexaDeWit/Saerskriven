import {
  layoutDiagram,
  type CanvasLayout,
  type CanvasNode,
} from '@saerskriven/canvas';
import { quotedForTerminal } from '@saerskriven/formats';
import type { Diagram, ElementId, Model } from '@saerskriven/model';
import { z } from 'zod';
import { crosses, holds, inside, overlap, routeOf } from './canvas-geometry.js';

const overlapSchema = z.object({
  diagram: z.string(),
  first: z.string(),
  second: z.string(),
});

const crossingSchema = z.object({
  diagram: z.string(),
  flow: z.string(),
  element: z.string(),
});

const outsideSchema = z.object({
  diagram: z.string(),
  boundary: z.string(),
  element: z.string(),
});

export const drawingChecksSchema = z.object({
  overlapping: z
    .array(overlapSchema)
    .describe(
      'Two actors, processes, stores or notes whose boxes overlap on a diagram.',
    ),
  crossed: z
    .array(crossingSchema)
    .describe(
      "A flow whose drawn route runs through the box of an actor, process, store or note that is not one of the flow's ends.",
    ),
  outside: z
    .array(outsideSchema)
    .describe(
      "An element a box boundary lists under containedElements that the same diagram draws, but not wholly inside the boundary's box.",
    ),
});

export type DrawingChecks = z.infer<typeof drawingChecksSchema>;

const boxedKinds: ReadonlySet<CanvasNode['kind']> = new Set([
  'actor',
  'process',
  'store',
  'text',
]);

/**
 * What makes each diagram of `model` hard to read, as the studio lays it
 * out: boxes that overlap, flows drawn through a box that is not one of
 * their ends, and elements a box boundary contains that it is drawn without.
 * Touching edges are not an overlap or a crossing. Each element is checked by
 * its bounding box, a process's ellipse included. A curve boundary has no
 * inside, so its containedElements are not checked.
 */
export function drawingChecks(model: Model): DrawingChecks {
  const laid = model.diagrams.map(
    (diagram) => [diagram, layoutDiagram(diagram, model)] as const,
  );
  return {
    overlapping: laid.flatMap(([diagram, layout]) =>
      overlapsOn(diagram, layout),
    ),
    crossed: laid.flatMap(([diagram, layout]) => crossingsOn(diagram, layout)),
    outside: laid.flatMap(([diagram, layout]) =>
      outsideOn(diagram, layout, model),
    ),
  };
}

/** The checks as the lines a text result carries, after a heading with their count. */
export function renderDrawingChecks(checks: DrawingChecks): readonly string[] {
  const total =
    checks.overlapping.length + checks.crossed.length + checks.outside.length;
  return [
    `drawing problems: ${String(total)}`,
    ...checks.overlapping.map(
      ({ diagram, first, second }) =>
        `  ${onDiagram(diagram)}: the boxes of ${quotedForTerminal(first)} and ${quotedForTerminal(second)} overlap`,
    ),
    ...checks.crossed.map(
      ({ diagram, flow, element }) =>
        `  ${onDiagram(diagram)}: flow ${quotedForTerminal(flow)} runs through ${quotedForTerminal(element)}`,
    ),
    ...checks.outside.map(
      ({ diagram, boundary, element }) =>
        `  ${onDiagram(diagram)}: boundary ${quotedForTerminal(boundary)} contains ${quotedForTerminal(element)}, drawn not wholly inside its box`,
    ),
  ];
}

function onDiagram(diagram: string): string {
  return `diagram ${quotedForTerminal(diagram)}`;
}

function boxedNodes(layout: CanvasLayout): readonly CanvasNode[] {
  return layout.nodes.filter((node) => boxedKinds.has(node.kind));
}

function overlapsOn(
  diagram: Diagram,
  layout: CanvasLayout,
): z.infer<typeof overlapSchema>[] {
  const nodes = boxedNodes(layout);
  return nodes.flatMap((node, index) =>
    nodes
      .slice(index + 1)
      .filter((other) => overlap(node, other))
      .map((other) => ({
        diagram: diagram.id,
        first: node.id,
        second: other.id,
      })),
  );
}

function crossingsOn(
  diagram: Diagram,
  layout: CanvasLayout,
): z.infer<typeof crossingSchema>[] {
  const nodes = boxedNodes(layout);
  return layout.edges.flatMap((edge) => {
    const ends = new Set<ElementId | undefined>([
      edge.sourceElement,
      edge.targetElement,
    ]);
    const route = routeOf(edge);
    return nodes
      .filter((node) => !ends.has(node.id) && crosses(route, node))
      .map((node) => ({
        diagram: diagram.id,
        flow: edge.id,
        element: node.id,
      }));
  });
}

function outsideOn(
  diagram: Diagram,
  layout: CanvasLayout,
  model: Model,
): z.infer<typeof outsideSchema>[] {
  const nodes = new Map(layout.nodes.map((node) => [node.id, node]));
  const edges = new Map(layout.edges.map((edge) => [edge.id, edge]));
  const boundaries = new Map(
    model.elements.flatMap((element) =>
      element.kind === 'trust-boundary'
        ? [[element.id, element.containedElements ?? []] as const]
        : [],
    ),
  );
  return layout.nodes
    .filter((node) => node.kind === 'boundary-box')
    .flatMap((boundary) =>
      (boundaries.get(boundary.id) ?? [])
        .filter((id) => {
          const node = nodes.get(id);
          const edge = edges.get(id);
          if (node !== undefined) {
            return node.kind !== 'boundary-curve' && !inside(node, boundary);
          }
          return (
            edge !== undefined &&
            !routeOf(edge).every((point) => holds(boundary, point))
          );
        })
        .map((element) => ({
          diagram: diagram.id,
          boundary: boundary.id,
          element,
        })),
    );
}
