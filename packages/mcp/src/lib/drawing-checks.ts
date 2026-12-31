import {
  boxesShareArea,
  boxHolds,
  edgePoints,
  holdsPoint,
  layoutDiagram,
  lineEntersBox,
  nodeBox,
  sameNodeBox,
  type CanvasLayout,
  type CanvasNode,
} from '@saerskriven/canvas';
import { escapedForTerminal, quotedForTerminal } from '@saerskriven/formats';
import type { Diagram, ElementId, Model } from '@saerskriven/model';
import { z } from 'zod';
import { routesCross } from './canvas-geometry.js';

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
      'Two actors, processes, stores or notes whose boxes overlap on a diagram, but not a note and a smaller box drawn wholly on it.',
    ),
  crossed: z
    .array(crossingSchema)
    .describe(
      "A flow whose drawn route runs through the box of an actor, process, store or note that is not one of the flow's ends, nor a note a smaller box is drawn wholly on.",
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
      "A flow's label over the label of flow `other` (`over` `label`), or over the box of an actor, process, store or note `other` that is not one of the flow's ends, nor a note a smaller box is drawn wholly on (`over` `box`).",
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
 * A note that wholly holds a smaller one of these boxes is taken as drawn behind it
 * on purpose, so neither that overlap nor a flow or a label over the note is
 * listed, while a box the note covers only in part still is.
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

type ProblemKind = keyof DrawingChecks;

type Entries = {
  readonly [Kind in ProblemKind]: DrawingChecks[Kind][number];
};

/** One drawing problem, by the kind it is listed under. */
export type DrawingProblem<Kind extends ProblemKind = ProblemKind> = {
  [Listed in Kind]: { readonly kind: Listed; readonly entry: Entries[Listed] };
}[Kind];

type Naming = (id: string) => string;

const wordings: {
  readonly [Kind in ProblemKind]: (entry: Entries[Kind], as: Naming) => string;
} = {
  overlapping: ({ first, second }, as) =>
    `the boxes of ${as(first)} and ${as(second)} overlap`,
  crossed: ({ flow, element }, as) =>
    `flow ${as(flow)} runs through ${as(element)}`,
  outside: ({ boundary, element }, as) =>
    `boundary ${as(boundary)} contains ${as(element)}, drawn not wholly inside its box`,
  flowCrossings: ({ first, second }, as) =>
    `flows ${as(first)} and ${as(second)} cross`,
  labelOverlaps: ({ flow, over, other }, as) =>
    `the label of flow ${as(flow)} lies over ${over === 'label' ? 'the label of flow' : 'the box of'} ${as(other)}`,
};

/** Every problem of `checks`, in the order the schema lists their kinds. */
export function problemsOf(checks: DrawingChecks): readonly DrawingProblem[] {
  return drawingChecksSchema
    .keyof()
    .options.flatMap((kind) => problemsOfKind(checks, kind));
}

function problemsOfKind<Kind extends ProblemKind>(
  checks: { readonly [Listed in Kind]: readonly Entries[Listed][] },
  kind: Kind,
): DrawingProblem<Kind>[] {
  return checks[kind].map((entry) => ({ kind, entry }));
}

/** The checks that list `problems` alone, as a page of a report does. */
export function checksOf(problems: readonly DrawingProblem[]): DrawingChecks {
  return {
    overlapping: problems.flatMap((problem) =>
      problem.kind === 'overlapping' ? [problem.entry] : [],
    ),
    crossed: problems.flatMap((problem) =>
      problem.kind === 'crossed' ? [problem.entry] : [],
    ),
    outside: problems.flatMap((problem) =>
      problem.kind === 'outside' ? [problem.entry] : [],
    ),
    flowCrossings: problems.flatMap((problem) =>
      problem.kind === 'flowCrossings' ? [problem.entry] : [],
    ),
    labelOverlaps: problems.flatMap((problem) =>
      problem.kind === 'labelOverlaps' ? [problem.entry] : [],
    ),
  };
}

/**
 * What a problem is between, in words, each element by its id and by what
 * `named` adds to it. The diagram it is on is not among them.
 */
export function problemText<Kind extends ProblemKind>(
  { kind, entry }: DrawingProblem<Kind>,
  named: (id: string) => string | undefined = () => undefined,
): string {
  return wordings[kind](entry, (id) => {
    const name = named(id);
    return name === undefined
      ? quotedForTerminal(id)
      : `${quotedForTerminal(id)} (${escapedForTerminal(name)})`;
  });
}

function boxedNodes(layout: CanvasLayout): readonly CanvasNode[] {
  return layout.nodes.filter((node) => boxedKinds.has(node.kind));
}

/**
 * The boxes of `nodes` a flow or its label should keep off: all but the notes
 * drawn behind others.
 */
function withoutBackdrops(nodes: readonly CanvasNode[]): readonly CanvasNode[] {
  return nodes.filter(
    (node) => !nodes.some((other) => other !== node && isBehind(node, other)),
  );
}

/** Whether `node` is a note with `other`, a smaller box, wholly on it. */
function isBehind(node: CanvasNode, other: CanvasNode): boolean {
  return (
    node.kind === 'text' &&
    boxHolds(nodeBox(node), nodeBox(other)) &&
    !sameNodeBox(node, other)
  );
}

function overlapsOn(
  diagram: Diagram,
  layout: CanvasLayout,
): z.infer<typeof overlapSchema>[] {
  const nodes = boxedNodes(layout);
  return nodes.flatMap((node, index) =>
    nodes
      .slice(index + 1)
      .filter(
        (other) =>
          boxesShareArea(nodeBox(node), nodeBox(other)) &&
          !isBehind(node, other) &&
          !isBehind(other, node),
      )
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
  const nodes = withoutBackdrops(boxedNodes(layout));
  return layout.edges.flatMap((edge) => {
    const ends = new Set<ElementId | undefined>([
      edge.sourceElement,
      edge.targetElement,
    ]);
    const route = edgePoints(edge);
    return nodes
      .filter(
        (node) => !ends.has(node.id) && lineEntersBox(route, nodeBox(node)),
      )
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
            return (
              node.kind !== 'boundary-curve' &&
              !boxHolds(nodeBox(boundary), nodeBox(node))
            );
          }
          return (
            edge !== undefined &&
            !edgePoints(edge).every((point) => holdsPoint(boundary, point))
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
    const route = edgePoints(edge);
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
  const nodes = withoutBackdrops(boxedNodes(layout));
  const labelled = layout.edges.flatMap((edge) => {
    const { backing } = edge.label;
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
        .filter((other) => boxesShareArea(backing, other.backing))
        .map((other) => ({
          diagram: diagram.id,
          flow: edge.id,
          over: 'label' as const,
          other: other.edge.id,
        })),
      ...nodes
        .filter(
          (node) =>
            !ends.has(node.id) && boxesShareArea(backing, nodeBox(node)),
        )
        .map((node) => ({
          diagram: diagram.id,
          flow: edge.id,
          over: 'box' as const,
          other: node.id,
        })),
    ];
  });
}
