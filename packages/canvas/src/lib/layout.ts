import {
  accentField,
  decimalsOf,
  drawnElements,
  elementsById,
  flowEndName,
  storedNumber,
  type Accent,
  type Diagram,
  type DrawnElement,
  type DrawnFlow,
  type DrawnFlowEndpoint,
  type DrawnTrustBoundary,
  type Element,
  type ElementId,
  type Model,
  type Point,
  type Size,
} from '@saerskriven/model';
import type { AwayEnd } from './away-ends.js';
import { badgesByElement, type ThreatBadge } from './badges.js';
import { drawnBounds, type CanvasBounds } from './bounds.js';
import { spreadEdges } from './edge-spread.js';
import {
  anchorsOf,
  flowGeometry,
  type PlacedEndpoint,
} from './flow-anchors.js';
import type { SideSpread } from './flow-spread.js';
import type { FlowLabelPlacement } from './flow-blocks.js';
import { flowLabelPlacements } from './flow-labels.js';
import { boxOfPoints } from './geometry.js';
import { nodeBoxesOf, type HandleSide, type NodeBox } from './handles.js';
import { memoizedByIdentity } from './memoized.js';
import { boundaryStrokeWidth } from './stylesheet.js';
import { settledCurveNames, type CurveNameSide } from './text-placement.js';

/**
 * A laid-out element: its model box, its badge, its accent where it holds
 * one, and for a boundary curve its waypoints in the node's own coordinates
 * and a box grown by the stroke width, so the stroke falls inside the node.
 * An accent is paint alone: no box, bound or label placement reads it.
 */
export type CanvasNode =
  | (CanvasNodeBase & { readonly kind: 'actor' })
  | (CanvasNodeBase & { readonly kind: 'process' })
  | (CanvasNodeBase & { readonly kind: 'store' })
  | (CanvasNodeBase & { readonly kind: 'text'; readonly text: string })
  | (CanvasNodeBase & { readonly kind: 'boundary-box' })
  | (CanvasNodeBase & {
      readonly kind: 'boundary-curve';
      readonly waypoints: readonly Point[];
      readonly nameSide: CurveNameSide | undefined;
    });

/** What kind of box an element takes on the canvas. */
export type CanvasNodeKind = CanvasNode['kind'];

/** A laid-out trust boundary. */
export type CanvasBoundaryNode = Extract<
  CanvasNode,
  { readonly kind: 'boundary-box' | 'boundary-curve' }
>;

/**
 * A laid-out flow before its label is placed. An end drawn away from an
 * element the diagram does not place is drawn at its own point, as a free end
 * is, and `sourceAway` or `targetAway` names the element it attaches to. An
 * attached end that shares its side with other ends, or is brought in line with
 * the flow's other end, holds its place along that side in `sourceSpread` or
 * `targetSpread`, and an end without one sits at the side's middle.
 */
export type CanvasEdgeGeometry = {
  readonly id: ElementId;
  readonly name: string;
  readonly outOfScope: boolean;
  readonly accent?: Accent;
  readonly badge: ThreatBadge | undefined;
  readonly source: Point;
  readonly target: Point;
  readonly sourceSide: HandleSide | undefined;
  readonly targetSide: HandleSide | undefined;
  readonly sourcePin: HandleSide | undefined;
  readonly targetPin: HandleSide | undefined;
  readonly sourceElement: ElementId | undefined;
  readonly targetElement: ElementId | undefined;
  readonly waypoints: readonly Point[];
  readonly bidirectional: boolean;
  readonly sourceAway?: AwayEnd;
  readonly targetAway?: AwayEnd;
  readonly sourceSpread?: SideSpread;
  readonly targetSpread?: SideSpread;
};

/**
 * A flow with its ends resolved to points and its label placed.
 * `sourceSide` and `targetSide` are the sides the ends were drawn at.
 * `sourcePin` and `targetPin` are the sides the model pins them to, which a
 * move keeps while an unpinned end follows the route.
 */
export type CanvasEdge = CanvasEdgeGeometry & {
  readonly label: FlowLabelPlacement;
};

/**
 * A flow endpoint the layout could not place, because it names an element
 * the canvas draws as no box, another flow for instance. The flow is left out
 * of the layout rather than given invented geometry.
 */
export type UnplacedEndpoint = {
  readonly flow: ElementId;
  readonly side: 'source' | 'target';
  readonly element: ElementId;
};

/**
 * A diagram ready to draw: the boundaries first, so they sit behind what
 * they enclose, then the remaining nodes in diagram order, then the flows.
 * Painting `nodes` and then `edges` gives that order, since a flow ends on
 * the outline of the node it points at rather than under it. `bounds` holds
 * everything that painting draws, on the terms of {@link CanvasBounds}.
 */
export type CanvasLayout = {
  readonly nodes: readonly CanvasNode[];
  readonly edges: readonly CanvasEdge[];
  readonly unplaced: readonly UnplacedEndpoint[];
  readonly bounds: CanvasBounds;
};

/**
 * One diagram of the model laid out. Every position and extent comes from
 * the model, and nothing is measured. Badges are read from the whole model,
 * since a threat names elements without naming a diagram.
 */
export function layoutDiagram(diagram: Diagram, model: Model): CanvasLayout {
  const { nodes, edges: drawn, unplaced } = laidOutFlows(diagram, model);
  const ordered = settledCurveNames([
    ...nodes.filter((node) => isBoundary(node)),
    ...nodes.filter((node) => !isBoundary(node)),
  ]);
  const labels = flowLabelPlacements(drawn.map(flowGeometry), ordered);
  const edges = drawn.map((edge, index) => ({ ...edge, label: labels[index] }));
  return {
    nodes: ordered,
    edges,
    unplaced,
    bounds: drawnBounds(ordered, edges),
  };
}

/** A diagram and the model it is drawn from. */
export type Drawing = {
  readonly diagram: Diagram;
  readonly model: Model;
};

/**
 * Whether two drawings look the same, badges and flags included. Everything a
 * layout adds to its nodes and flows, the place of a flow's name among them,
 * follows from those, so nothing past them is laid out.
 */
export function drawnAlike(one: Drawing, other: Drawing): boolean {
  return (
    (one.diagram === other.diagram &&
      drawnFrom.every((held) => one.model[held] === other.model[held])) ||
    outlineOf(one) === outlineOf(other)
  );
}

/** What of a model a drawing reads beside its diagram. */
const drawnFrom = [
  'elements',
  'threats',
  'mitigations',
  'assumptions',
] as const satisfies readonly (keyof Model)[];

function outlineOf({ diagram, model }: Drawing): string {
  const { nodes, edges } = laidOutFlows(diagram, model);
  return JSON.stringify([nodes, edges]);
}

/**
 * The nodes of one diagram in diagram order and its flows with their ends
 * spread along their sides, as {@link layoutDiagram} draws them but with no
 * flow label placed and no boundary name settled.
 */
export type LaidOutFlows = {
  readonly nodes: readonly CanvasNode[];
  readonly edges: readonly CanvasEdgeGeometry[];
  readonly unplaced: readonly UnplacedEndpoint[];
};

const sharedBadges = memoizedByIdentity(badgesByElement);
const sharedElements = memoizedByIdentity(elementsById);

/**
 * What {@link layoutDiagram} works out before it places the flow labels, for
 * a caller that needs only where the boxes stand and the flows run, at a
 * fraction of the cost on a drawing with many flows.
 */
export function laidOutFlows(diagram: Diagram, model: Model): LaidOutFlows {
  const badges = sharedBadges(model);
  const elements = drawnElements(model, diagram);
  const nodes = elements.flatMap((element) => nodesOf(element, badges));
  const boxes = nodeBoxesOf(nodes);
  const everywhere = sharedElements(model.elements);
  const placed = elements.flatMap((element) =>
    element.kind === 'flow'
      ? [placeFlow(element, boxes, badges, everywhere)]
      : [],
  );
  return {
    nodes,
    edges: spreadEdges(
      placed.flatMap((flow) => (flow.edge === undefined ? [] : [flow.edge])),
      boxes,
      processIds(nodes),
    ),
    unplaced: placed.flatMap((flow) => flow.unplaced),
  };
}

/** The ids of the laid-out nodes drawn as an ellipse: the processes. */
export function processIds(nodes: readonly CanvasNode[]): Set<ElementId> {
  return new Set(
    nodes.flatMap((node) => (node.kind === 'process' ? [node.id] : [])),
  );
}

/** Whether a laid-out node is a trust boundary. */
export function isBoundary(node: CanvasNode): node is CanvasBoundaryNode {
  return node.kind === 'boundary-box' || node.kind === 'boundary-curve';
}

/**
 * Converts one model element into the node the canvas draws, if any. A
 * boundary curve's box is worked out from its points and the stroke width,
 * and written at the most decimals any of them has, so it carries none of
 * the noise of that arithmetic.
 */
export function canvasNodeOf(
  element: DrawnElement,
  badge?: ThreatBadge,
): CanvasNode | undefined {
  if (element.kind === 'flow') {
    return undefined;
  }
  if (element.kind === 'trust-boundary') {
    return boundaryNode(element, badge);
  }
  const base = {
    id: element.id,
    name: element.name,
    outOfScope: element.outOfScope,
    position: element.position,
    size: element.size,
    badge,
    ...accentField(element),
  };
  if (element.kind === 'text') {
    return { ...base, kind: 'text', text: element.text };
  }
  return { ...base, kind: element.kind };
}

type CanvasNodeBase = {
  readonly id: ElementId;
  readonly name: string;
  readonly outOfScope: boolean;
  readonly position: Point;
  readonly size: Size;
  readonly badge: ThreatBadge | undefined;
  readonly accent?: Accent;
};

type ResolvedEndpoint =
  | PlacedEndpoint
  | { readonly kind: 'unplaced'; readonly element: ElementId };

type PlacedFlow = {
  readonly edge: CanvasEdgeGeometry | undefined;
  readonly unplaced: readonly UnplacedEndpoint[];
};

function nodesOf(
  element: DrawnElement,
  badges: ReadonlyMap<ElementId, ThreatBadge>,
): CanvasNode[] {
  const node = canvasNodeOf(element, badges.get(element.id));
  return node === undefined ? [] : [node];
}

function boundaryNode(
  element: DrawnTrustBoundary,
  badge: ThreatBadge | undefined,
): CanvasNode {
  const base = {
    id: element.id,
    name: element.name,
    outOfScope: element.outOfScope,
    ...accentField(element),
    badge,
  };
  if (element.shape.kind === 'curve') {
    const { waypoints } = element.shape;
    const { minX, minY, maxX, maxY } = boxOfPoints(waypoints) ?? noExtent;
    const origin = {
      x: sumOf(minX, -boundaryStrokeWidth),
      y: sumOf(minY, -boundaryStrokeWidth),
    };
    return {
      ...base,
      kind: 'boundary-curve',
      nameSide: undefined,
      position: origin,
      size: {
        width: sumOf(maxX, -minX, boundaryStrokeWidth * 2),
        height: sumOf(maxY, -minY, boundaryStrokeWidth * 2),
      },
      waypoints: waypoints.map((point) => ({
        x: point.x - origin.x,
        y: point.y - origin.y,
      })),
    };
  }
  return {
    ...base,
    kind: 'boundary-box',
    position: element.shape.position,
    size: element.shape.size,
  };
}

const noExtent = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

function sumOf(...terms: readonly number[]): number {
  return storedNumber(
    terms.reduce((total, term) => total + term, 0),
    Math.max(...terms.map(decimalsOf)),
  );
}

function placeFlow(
  flow: DrawnFlow,
  boxes: ReadonlyMap<ElementId, NodeBox>,
  badges: ReadonlyMap<ElementId, ThreatBadge>,
  everywhere: ReadonlyMap<ElementId, Element>,
): PlacedFlow {
  const source = resolveEndpoint(flow.source, boxes);
  const target = resolveEndpoint(flow.target, boxes);
  const unplaced = [
    ...unplacedOf(flow, 'source', source),
    ...unplacedOf(flow, 'target', target),
  ];
  if (source.kind === 'unplaced' || target.kind === 'unplaced') {
    return { edge: undefined, unplaced };
  }
  const sourcePin = pinOf(flow.source);
  const targetPin = pinOf(flow.target);
  const anchors = anchorsOf(
    source,
    target,
    flow.waypoints,
    sourcePin,
    targetPin,
  );
  return {
    edge: {
      id: flow.id,
      name: flow.name,
      outOfScope: flow.outOfScope,
      ...accentField(flow),
      badge: badges.get(flow.id),
      source: anchors.source.point,
      target: anchors.target.point,
      sourceSide: anchors.source.side,
      targetSide: anchors.target.side,
      sourcePin,
      targetPin,
      sourceElement: anchors.source.element,
      targetElement: anchors.target.element,
      waypoints: flow.waypoints,
      bidirectional: flow.bidirectional,
      ...awayField('sourceAway', flow.source, everywhere),
      ...awayField('targetAway', flow.target, everywhere),
    },
    unplaced,
  };
}

function awayField(
  field: 'sourceAway' | 'targetAway',
  endpoint: DrawnFlowEndpoint,
  everywhere: ReadonlyMap<ElementId, Element>,
): { readonly sourceAway?: AwayEnd; readonly targetAway?: AwayEnd } {
  if (endpoint.kind !== 'away') {
    return {};
  }
  const element = everywhere.get(endpoint.element);
  const away = {
    element: endpoint.element,
    name: flowEndName(
      element === undefined
        ? { kind: 'missing', element: endpoint.element }
        : { kind: 'element', element },
      '',
    ),
  };
  return field === 'sourceAway' ? { sourceAway: away } : { targetAway: away };
}

function resolveEndpoint(
  endpoint: DrawnFlowEndpoint,
  boxes: ReadonlyMap<ElementId, NodeBox>,
): ResolvedEndpoint {
  if (endpoint.kind !== 'attached') {
    return { kind: 'free', point: endpoint.position };
  }
  const box = boxes.get(endpoint.element);
  return box === undefined
    ? { kind: 'unplaced', element: endpoint.element }
    : { kind: 'node', element: endpoint.element, box };
}

function unplacedOf(
  flow: DrawnFlow,
  side: 'source' | 'target',
  resolved: ResolvedEndpoint,
): UnplacedEndpoint[] {
  return resolved.kind === 'unplaced'
    ? [{ flow: flow.id, side, element: resolved.element }]
    : [];
}

function pinOf(endpoint: DrawnFlowEndpoint): HandleSide | undefined {
  return endpoint.kind === 'attached' ? endpoint.side : undefined;
}
