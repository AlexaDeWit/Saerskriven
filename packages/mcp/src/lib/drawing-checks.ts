import {
  holdsPoint,
  layoutDiagram,
  type CanvasEdge,
  type CanvasLayout,
  type CanvasNode,
} from '@saerskriven/canvas';
import { quotedForTerminal } from '@saerskriven/formats';
import type { Diagram, ElementId, Model } from '@saerskriven/model';
import { z } from 'zod';
import {
  crosses,
  inside,
  overlap,
  routeOf,
  routesCross,
  type Box,
} from './canvas-geometry.js';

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

const flowCrossingSchema = z.object({
  diagram: z.string(),
  first: z.string(),
  second: z.string(),
});

const labelOverlapSchema = z.object({
  diagram: z.string(),
  flow: z.string(),
  over: z.enum(['label', 'box']),
  other: z.string(),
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
  flowCrossings: z
    .array(flowCrossingSchema)
    .describe(
      'Two flows whose drawn routes cross, touch or run along each other anywhere but at a point where both end and the stretch they share from it before they part.',
    ),
  labelOverlaps: z
    .array(labelOverlapSchema)
    .describe(
      "A flow's label over the label of flow `other` (`over` `label`), or over the box of an actor, process, store or note `other` that is not one of the flow's ends (`over` `box`).",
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
 * their ends, elements a box boundary contains that it is drawn without,
 * flows whose routes cross, and flow labels over another label or a box.
 * Touching edges are not an overlap or a crossing of boxes, while two routes
 * that touch cross unless they only share a point where both end. Each
 * element is checked by its bounding box, a process's ellipse included. A
 * curve boundary has no inside, so its containedElements are not checked.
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
    flowCrossings: laid.flatMap(([diagram, layout]) =>
      flowCrossingsOn(diagram, layout),
    ),
    labelOverlaps: laid.flatMap(([diagram, layout]) =>
      labelOverlapsOn(diagram, layout),
    ),
  };
}

/** The checks as the lines a text result carries, after a heading with their count. */
export function renderDrawingChecks(checks: DrawingChecks): readonly string[] {
  const problems = drawingProblems(checks);
  return [
    `drawing problems: ${String(problems.length)}`,
    ...problems.map(
      ({ diagram, problem }) =>
        `  diagram ${quotedForTerminal(diagram)}: ${problem}`,
    ),
  ];
}

/** Each problem of `checks` in words that name what it is between, with the diagram it is on. */
export function drawingProblems(
  checks: DrawingChecks,
): readonly { readonly diagram: string; readonly problem: string }[] {
  return [
    ...checks.overlapping.map(({ diagram, first, second }) => ({
      diagram,
      problem: `the boxes of ${quotedForTerminal(first)} and ${quotedForTerminal(second)} overlap`,
    })),
    ...checks.crossed.map(({ diagram, flow, element }) => ({
      diagram,
      problem: `flow ${quotedForTerminal(flow)} runs through ${quotedForTerminal(element)}`,
    })),
    ...checks.outside.map(({ diagram, boundary, element }) => ({
      diagram,
      problem: `boundary ${quotedForTerminal(boundary)} contains ${quotedForTerminal(element)}, drawn not wholly inside its box`,
    })),
    ...checks.flowCrossings.map(({ diagram, first, second }) => ({
      diagram,
      problem: `flows ${quotedForTerminal(first)} and ${quotedForTerminal(second)} cross`,
    })),
    ...checks.labelOverlaps.map(({ diagram, flow, over, other }) => ({
      diagram,
      problem: `the label of flow ${quotedForTerminal(flow)} lies over ${over === 'label' ? 'the label of flow' : 'the box of'} ${quotedForTerminal(other)}`,
    })),
  ];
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
            !routeOf(edge).every((point) => holdsPoint(boundary, point))
          );
        })
        .map((element) => ({
          diagram: diagram.id,
          boundary: boundary.id,
          element,
        })),
    );
}

function flowCrossingsOn(
  diagram: Diagram,
  layout: CanvasLayout,
): z.infer<typeof flowCrossingSchema>[] {
  const routes = layout.edges.map((edge, index) => {
    const route = routeOf(edge);
    const xs = route.map((point) => point.x);
    const ys = route.map((point) => point.y);
    return {
      id: edge.id,
      index,
      route,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  });
  const byLeft = [...routes];
  byLeft.sort((one, other) => one.minX - other.minX || one.index - other.index);
  const pairs: (readonly [number, number])[] = [];
  byLeft.forEach((one, at) => {
    for (
      let next = at + 1;
      next < byLeft.length && byLeft[next].minX <= one.maxX;
      next += 1
    ) {
      const [first, second] =
        one.index < byLeft[next].index
          ? [one, byLeft[next]]
          : [byLeft[next], one];
      if (
        first.minY <= second.maxY &&
        second.minY <= first.maxY &&
        routesCross(first.route, second.route)
      ) {
        pairs.push([first.index, second.index]);
      }
    }
  });
  pairs.sort((one, other) => one[0] - other[0] || one[1] - other[1]);
  return pairs.map(([first, second]) => ({
    diagram: diagram.id,
    first: routes[first].id,
    second: routes[second].id,
  }));
}

function labelOverlapsOn(
  diagram: Diagram,
  layout: CanvasLayout,
): z.infer<typeof labelOverlapSchema>[] {
  const nodes = boxedNodes(layout);
  const labelled = layout.edges.flatMap((edge) => {
    const backing = labelBox(edge);
    return backing === undefined ? [] : [{ edge, backing }];
  });
  return labelled.flatMap(({ edge, backing }, index) => {
    const ends = new Set<ElementId | undefined>([
      edge.sourceElement,
      edge.targetElement,
    ]);
    return [
      ...labelled
        .slice(index + 1)
        .filter((other) => overlap(backing, other.backing))
        .map((other) => ({
          diagram: diagram.id,
          flow: edge.id,
          over: 'label' as const,
          other: other.edge.id,
        })),
      ...nodes
        .filter((node) => !ends.has(node.id) && overlap(backing, node))
        .map((node) => ({
          diagram: diagram.id,
          flow: edge.id,
          over: 'box' as const,
          other: node.id,
        })),
    ];
  });
}

function labelBox(edge: CanvasEdge): Box | undefined {
  const { backing } = edge.label;
  return backing === undefined
    ? undefined
    : {
        position: { x: backing.minX, y: backing.minY },
        size: {
          width: backing.maxX - backing.minX,
          height: backing.maxY - backing.minY,
        },
      };
}
