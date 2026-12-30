import { storedNumber, type ElementId, type Point } from '@saerskriven/model';
import {
  BaseEdge,
  Handle,
  Position,
  useInternalNode,
  useNodesStore,
  useViewportStore,
  ViewportPortal,
  type Edge,
  type EdgeProps,
  type InternalNode,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  useContext,
  useId,
  useState,
  type FocusEventHandler,
  type ReactElement,
  type Ref,
} from 'react';
import {
  badgeAnchor,
  badgeStackOf,
  badgeStepsOut,
  selectedBadgeAnchorAt,
  ThreatBadgeGlyph,
  type BadgeMarks,
  type ThreatBadge,
} from './badges.js';
import { drawnBounds } from './bounds.js';
import { edgePoints } from './flow-anchors.js';
import { shiftedBy, type Box } from './geometry.js';
import {
  ElementGlyph,
  flowBlockGlyph,
  FlowGlyph,
  rectOfBox,
} from './glyphs.js';
import {
  handleSides,
  nodeBoxesOf,
  type HandleSide,
  type NodeBox,
} from './handles.js';
import { layoutDuringMove, reanchoredFlow } from './layout-move.js';
import {
  isBoundary,
  type CanvasBoundaryNode,
  type CanvasEdge,
  type CanvasLayout,
  type CanvasNode,
  type CanvasNodeKind,
} from './layout.js';
import { svgNumber } from './numbers.js';
import { polylinePath, smoothPath } from './paths.js';
import { ResizeControls, type ResizeLabels } from './resize-controls.js';
import { CoarsePointer, viewportScale } from './resize-frame.js';
import { nodeAtSize, pointerDecimals, type GestureInput } from './resizing.js';
import { canvasClassNames, canvasInteractionClassNames } from './stylesheet.js';
import { focusRing, interactionWidths } from './tokens.js';

export type CanvasNodeData = { readonly node: CanvasNode };

export type CanvasFlowNode = Node<CanvasNodeData, CanvasNodeKind>;

export type CanvasEdgeData = {
  readonly edge: CanvasEdge;
  readonly boxes?: ReadonlyMap<ElementId, NodeBox>;
  readonly sourceBox?: NodeBox;
  readonly targetBox?: NodeBox;
};

export type CanvasFlowEdge = Edge<CanvasEdgeData, 'flow'>;

export const freeEndNodeKind = 'free-end';

export type FlowEndSide = 'source' | 'target';

export type CanvasFreeEndData = Record<string, never>;

export type CanvasFreeEndNode = Node<CanvasFreeEndData, typeof freeEndNodeKind>;

/**
 * Draws at the live extent during resizing. Accessible naming, and what is
 * said when `onResizeRefused` reports an arrow key the least extent blocks,
 * are the mounting canvas's.
 * A selected boundary raises its badge through the viewport portal.
 * Side handles require `connectionMode={ConnectionMode.Loose}`.
 */
export function CanvasNodeBody({
  controlsVisible = true,
  data,
  drawingRef,
  height,
  isConnectable,
  marks,
  onResize,
  onResizeEnd,
  onResizeRefused,
  positionAbsoluteX,
  positionAbsoluteY,
  resizeLabels,
  resizing = false,
  selected,
  textVisible = true,
  width,
}: NodeProps<CanvasFlowNode> & {
  readonly controlsVisible?: boolean;
  readonly drawingRef?: Ref<SVGSVGElement>;
  readonly marks: BadgeMarks;
  readonly resizeLabels: ResizeLabels;
  readonly onResize?: () => void;
  readonly onResizeEnd?: (box: NodeBox, input: GestureInput) => void;
  readonly onResizeRefused?: () => void;
  readonly resizing?: boolean;
  readonly textVisible?: boolean;
}): ReactElement {
  const shownSize = resizing
    ? {
        width: width ?? data.node.size.width,
        height: height ?? data.node.size.height,
      }
    : data.node.size;
  const shownNode =
    shownSize.width === data.node.size.width &&
    shownSize.height === data.node.size.height
      ? data.node
      : nodeAtSize(data.node, shownSize);
  const raised = selected && isBoundary(shownNode) && badgeStepsOut(shownNode);
  const badge = (
    <BadgeLayer
      at={raised ? { x: positionAbsoluteX, y: positionAbsoluteY } : undefined}
      marks={marks}
      node={shownNode}
      selected={selected}
    />
  );
  return (
    <>
      <svg
        ref={drawingRef}
        width={svgNumber(shownSize.width)}
        height={svgNumber(shownSize.height)}
        style={{ display: 'block' }}
        overflow="visible"
        aria-hidden="true"
      >
        {isBoundary(shownNode) ? <BoundaryHitTarget node={shownNode} /> : null}
        <ElementGlyph
          badgeVisible={false}
          marks={marks}
          node={shownNode}
          textVisible={textVisible}
        />
      </svg>
      {handleSides.map((side) => (
        <Handle
          key={side}
          id={side}
          type="source"
          position={handlePlacement[side]}
          isConnectable={isConnectable}
          style={controlsVisible ? undefined : { visibility: 'hidden' }}
        />
      ))}
      {selected ? (
        <ResizeControls
          labels={resizeLabels}
          node={data.node}
          onResize={onResize}
          onResizeEnd={onResizeEnd}
          onResizeRefused={onResizeRefused}
          visible={controlsVisible}
        />
      ) : null}
      {raised ? <ViewportPortal>{badge}</ViewportPortal> : badge}
    </>
  );
}

/**
 * Follows live endpoints and raises the name block while its line stays in the edge layer.
 * The mounting canvas redirects native focus through `onBlockFocus`.
 */
export function CanvasEdgeBody({
  data,
  id,
  interactionWidth,
  marks,
  onBlockFocus,
  renderBlock = defaultBlockPortal,
  selected,
  selectable,
  source,
  target,
  textVisible = true,
}: EdgeProps<CanvasFlowEdge> & {
  readonly marks: BadgeMarks;
  readonly onBlockFocus?: FocusEventHandler<SVGElement>;
  readonly renderBlock?: (block: ReactElement) => ReactElement | null;
  readonly textVisible?: boolean;
}): ReactElement | null {
  const [blockHovered, setBlockHovered] = useState(false);
  const clipId = useId();
  const focusId = useId();
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);
  const groupMovement = useNodesStore((state) => {
    if (!selected || data?.boxes === undefined) {
      return '0,0';
    }
    for (const [nodeId, settled] of data.boxes) {
      const node = state.nodeLookup.get(nodeId);
      if (node?.selected !== true) {
        continue;
      }
      const x = node.internals.positionAbsolute.x - settled.position.x;
      const y = node.internals.positionAbsolute.y - settled.position.y;
      if (x !== 0 || y !== 0) {
        return `${String(x)},${String(y)}`;
      }
    }
    return '0,0';
  });
  if (data === undefined) {
    return null;
  }
  const [x = 0, y = 0] = groupMovement.split(',').map(Number);
  const offset = { x, y };
  const edge = reanchoredFlow(
    data.edge,
    liveBox(data.sourceBox, sourceNode, offset),
    liveBox(data.targetBox, targetNode, offset),
    offset,
  );
  const path = polylinePath(edgePoints(edge));
  const backing = edge.label.backing;
  return (
    <>
      <BaseEdge
        path={path}
        interactionWidth={interactionWidth ?? interactionWidths.flow}
        strokeOpacity={0}
      />
      <g aria-hidden="true" data-flow-block-hovered={blockHovered || undefined}>
        {backing === undefined
          ? null
          : rectOfBox(undefined, backing, {
              fill: 'none',
              pointerEvents: 'none',
            })}
        <FlowGlyph blockVisible={false} edge={edge} marks={marks} />
      </g>
      <FlowFocusRing edge={edge} id={focusId} />
      {backing === undefined
        ? null
        : renderBlock(
            flowBlockLayer({
              backing,
              clipId,
              edge,
              id,
              interactionWidth: interactionWidth ?? interactionWidths.flow,
              marks,
              onHover: setBlockHovered,
              onFocus: onBlockFocus,
              path,
              selectable,
              textVisible,
            }),
          )}
    </>
  );
}

/** Resolves a free endpoint without adding a mark to the drawing. */
export function CanvasFreeEndBody(): ReactElement {
  return (
    <Handle
      type={freeEndHandle.type}
      position={freeEndHandle.position}
      style={{
        left: freeEndHandle.x,
        top: freeEndHandle.y,
        width: freeEndHandle.width,
        height: freeEndHandle.height,
        minWidth: freeEndHandle.width,
        minHeight: freeEndHandle.height,
        border: 0,
        transform: 'none',
        visibility: 'hidden',
      }}
    />
  );
}

/** Keeps model extents and places boundaries below regular nodes. */
export function toReactFlowNodes(layout: CanvasLayout): CanvasFlowNode[] {
  return layout.nodes.map((node) => {
    const boundary = isBoundary(node);
    return {
      id: node.id,
      type: node.kind,
      position: node.position,
      width: node.size.width,
      height: node.size.height,
      data: { node },
      style: boundary ? { pointerEvents: 'none' } : undefined,
      zIndex: boundary ? boundaryZIndex : nodeZIndex,
    };
  });
}

/** Uses the layout's handle sides and supplies invisible anchors for free ends. */
export function toReactFlowEdges(layout: CanvasLayout): CanvasFlowEdge[] {
  const boxes = nodeBoxesOf(layout.nodes);
  return layout.edges.map((edge) => ({
    id: edge.id,
    type: 'flow',
    source: edge.sourceElement ?? flowEndNodeId(edge.id, 'source'),
    target: edge.targetElement ?? flowEndNodeId(edge.id, 'target'),
    sourceHandle: edge.sourceSide,
    targetHandle: edge.targetSide,
    data: {
      edge,
      boxes,
      sourceBox:
        edge.sourceElement === undefined
          ? undefined
          : boxes.get(edge.sourceElement),
      targetBox:
        edge.targetElement === undefined
          ? undefined
          : boxes.get(edge.targetElement),
    },
    interactionWidth: interactionWidths.flow,
  }));
}

/** Free endpoints carry declared handles and exclude gestures and accessibility. */
export function freeEndNodes(layout: CanvasLayout): CanvasFreeEndNode[] {
  return layout.edges.flatMap((edge) => [
    ...anchorOf(edge, 'source'),
    ...anchorOf(edge, 'target'),
  ]);
}

export function flowEndNodeId(flow: ElementId, side: FlowEndSide): string {
  return `${flow}-${side}`;
}

/**
 * The layout at the positions React Flow holds during a gesture, each stored
 * at {@link pointerDecimals} as the gesture will store it, so what is drawn
 * during the gesture is what it leaves. The first moving selected node
 * supplies the shared offset for selected flows.
 */
export function layoutAtReactFlowNodes(
  layout: CanvasLayout,
  nodes: readonly (CanvasFlowNode | CanvasFreeEndNode)[],
  selection: readonly ElementId[],
  exactLabels = true,
  labelBases: ReadonlyMap<string, CanvasEdge> = new Map(),
): CanvasLayout {
  const original = new Map<string, CanvasNode>(
    layout.nodes.map((node) => [node.id, node]),
  );
  const selected = new Set(selection);
  const boxes = new Map<ElementId, NodeBox>();
  let offset = { x: 0, y: 0 };
  for (const node of nodes) {
    const settled = original.get(node.id);
    if (
      settled !== undefined &&
      selected.has(settled.id) &&
      offset.x === 0 &&
      offset.y === 0
    ) {
      offset = {
        x: node.position.x - settled.position.x,
        y: node.position.y - settled.position.y,
      };
    }
  }
  for (const node of nodes) {
    const settled = original.get(node.id);
    if (settled === undefined) {
      continue;
    }
    boxes.set(
      settled.id,
      storedBox(settled, {
        position:
          selected.has(settled.id) && (offset.x !== 0 || offset.y !== 0)
            ? shiftedBy(settled.position, offset)
            : node.position,
        size: {
          width: node.measured?.width ?? node.width ?? settled.size.width,
          height: node.measured?.height ?? node.height ?? settled.size.height,
        },
      }),
    );
  }
  return layoutDuringMove(
    layout,
    boxes,
    selected,
    offset,
    exactLabels,
    labelBases,
  );
}

const anchorExtent = 1;

const freeEndHandle = {
  type: 'source',
  position: Position.Top,
  x: 0,
  y: 0,
  width: anchorExtent,
  height: anchorExtent,
} as const satisfies NonNullable<CanvasFreeEndNode['handles']>[number];

const boundaryZIndex = -1;

const nodeZIndex = 0;

const handlePlacement = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
} as const satisfies Record<HandleSide, Position>;

function FlowFocusRing({
  edge,
  id,
}: {
  readonly edge: CanvasEdge;
  readonly id: string;
}): ReactElement {
  const { x, y, width, height } = drawnBounds([], [edge]);
  const offset = Number.parseFloat(focusRing.offset);
  const reach = offset + Number.parseFloat(focusRing.width);
  return (
    <g aria-hidden="true" pointerEvents="none">
      <defs>
        <filter
          id={id}
          colorInterpolationFilters="sRGB"
          filterUnits="userSpaceOnUse"
          primitiveUnits="userSpaceOnUse"
          x={svgNumber(x - reach)}
          y={svgNumber(y - reach)}
          width={svgNumber(width + reach * 2)}
          height={svgNumber(height + reach * 2)}
        >
          <feFlood
            className={canvasInteractionClassNames.flowFocusInk}
            result="outer"
          />
          <feFlood
            x={svgNumber(x - offset)}
            y={svgNumber(y - offset)}
            width={svgNumber(width + offset * 2)}
            height={svgNumber(height + offset * 2)}
            result="inner"
          />
          <feComposite in="outer" in2="inner" operator="out" />
        </filter>
      </defs>
      {rectOfBox(
        canvasInteractionClassNames.flowFocusRing,
        { minX: x, minY: y, maxX: x + width, maxY: y + height },
        { fill: 'none', stroke: 'none', filter: `url(#${id})` },
      )}
    </g>
  );
}

function flowBlockLayer({
  backing,
  clipId,
  edge,
  id,
  interactionWidth,
  marks,
  onHover,
  onFocus,
  path,
  selectable,
  textVisible,
}: {
  readonly backing: Box;
  readonly clipId: string;
  readonly edge: CanvasEdge;
  readonly id: string;
  readonly interactionWidth: number;
  readonly marks: BadgeMarks;
  readonly onHover: (hovered: boolean) => void;
  readonly onFocus: FocusEventHandler<SVGElement> | undefined;
  readonly path: string;
  readonly selectable: boolean | undefined;
  readonly textVisible: boolean;
}): ReactElement {
  return (
    <g
      aria-hidden="true"
      className={`${canvasInteractionClassNames.flowBlockLayer} ${canvasClassNames.element} nopan`}
      data-id={id}
      data-testid={`rf__flow-block-${id}`}
      pointerEvents={selectable === false ? 'none' : 'visibleStroke'}
      onFocus={onFocus}
      tabIndex={-1}
      onMouseEnter={() => {
        onHover(true);
      }}
      onMouseLeave={() => {
        onHover(false);
      }}
      style={{
        cursor: selectable ? 'pointer' : undefined,
      }}
    >
      <defs>
        <clipPath id={clipId}>{rectOfBox(undefined, backing)}</clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <BaseEdge
          path={path}
          interactionWidth={0}
          strokeOpacity={0}
          style={{ strokeWidth: Math.max(1, interactionWidth) }}
        />
      </g>
      {flowBlockGlyph({ edge, marks, textVisible })}
    </g>
  );
}

function defaultBlockPortal(block: ReactElement): ReactElement {
  return (
    <ViewportPortal>
      <svg
        aria-hidden="true"
        className={canvasInteractionClassNames.flowBlockSurface}
        width={1}
        height={1}
        overflow="visible"
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, top: 0 }}
      >
        {block}
      </svg>
    </ViewportPortal>
  );
}

function BadgeLayer({
  at = { x: 0, y: 0 },
  marks,
  node,
  selected,
}: {
  readonly at?: Point;
  readonly marks: BadgeMarks;
  readonly node: CanvasNode;
  readonly selected: boolean;
}): ReactElement | null {
  if (node.badge === undefined) {
    return null;
  }
  return (
    <svg
      aria-hidden="true"
      className={canvasInteractionClassNames.badgeLayer}
      height={svgNumber(node.size.height)}
      overflow="visible"
      pointerEvents="none"
      style={{ position: 'absolute', left: at.x, top: at.y }}
      width={svgNumber(node.size.width)}
    >
      <g
        className={node.outOfScope ? canvasClassNames.outOfScope : undefined}
        pointerEvents={isBoundary(node) ? undefined : 'visiblePainted'}
      >
        {selected && badgeStepsOut(node) ? (
          <SteppedOutBadge badge={node.badge} marks={marks} node={node} />
        ) : (
          <ThreatBadgeGlyph
            badge={node.badge}
            at={badgeAnchor(node.size)}
            stack={badgeStackOf(node)}
            marks={marks}
          />
        )}
      </g>
    </svg>
  );
}

function SteppedOutBadge({
  badge,
  marks,
  node,
}: {
  readonly badge: ThreatBadge;
  readonly marks: BadgeMarks;
  readonly node: CanvasNode;
}): ReactElement {
  const scale = useViewportStore(viewportScale);
  const coarse = useContext(CoarsePointer);
  return (
    <ThreatBadgeGlyph
      badge={badge}
      at={selectedBadgeAnchorAt(node, scale, coarse)}
      stack={badgeStackOf(node)}
      marks={marks}
    />
  );
}

function BoundaryHitTarget({
  node,
}: {
  readonly node: CanvasBoundaryNode;
}): ReactElement {
  const interaction = {
    'aria-hidden': true,
    className: canvasInteractionClassNames.boundaryHitTarget,
    fill: 'none',
    pointerEvents: 'stroke',
    stroke: 'transparent',
    strokeWidth: svgNumber(interactionWidths.boundary),
  } as const;
  return node.kind === 'boundary-box' ? (
    <rect
      {...interaction}
      width={svgNumber(node.size.width)}
      height={svgNumber(node.size.height)}
    />
  ) : (
    <path {...interaction} d={smoothPath(node.waypoints)} />
  );
}

function liveBox(
  settled: NodeBox | undefined,
  node: InternalNode | undefined,
  groupOffset: Point,
): NodeBox | undefined {
  if (settled === undefined || node === undefined) {
    return undefined;
  }
  const { width, height } = node;
  if (width === undefined || height === undefined) {
    return undefined;
  }
  return storedBox(settled, {
    position:
      node.selected && (groupOffset.x !== 0 || groupOffset.y !== 0)
        ? shiftedBy(settled.position, groupOffset)
        : node.internals.positionAbsolute,
    size: { width, height },
  });
}

function storedBox(settled: NodeBox, box: NodeBox): NodeBox {
  const moved =
    box.position.x !== settled.position.x ||
    box.position.y !== settled.position.y;
  return {
    position: moved
      ? {
          x: storedNumber(box.position.x, pointerDecimals),
          y: storedNumber(box.position.y, pointerDecimals),
        }
      : settled.position,
    size: {
      width: storedOr(settled.size.width, box.size.width),
      height: storedOr(settled.size.height, box.size.height),
    },
  };
}

function storedOr(settled: number, live: number): number {
  return live === settled ? settled : storedNumber(live, pointerDecimals);
}

function anchorOf(edge: CanvasEdge, side: FlowEndSide): CanvasFreeEndNode[] {
  const element = side === 'source' ? edge.sourceElement : edge.targetElement;
  if (element !== undefined) {
    return [];
  }
  return [
    {
      id: flowEndNodeId(edge.id, side),
      type: freeEndNodeKind,
      position: side === 'source' ? edge.source : edge.target,
      width: anchorExtent,
      height: anchorExtent,
      handles: [freeEndHandle],
      data: {},
      draggable: false,
      selectable: false,
      focusable: false,
      connectable: false,
      deletable: false,
      domAttributes: { 'aria-hidden': true, 'aria-roledescription': undefined },
    },
  ];
}
