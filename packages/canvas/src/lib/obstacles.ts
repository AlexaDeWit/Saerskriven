import type { Point, Size } from '@saerskriven/model';
import { badgeBox, badgeStackOf, placedBadgeAnchor } from './badges.js';
import {
  boxesOverlap,
  boxMeetsEllipse,
  segmentMeetsBox,
  segmentsOfBox,
  segmentsOfPolyline,
  shiftedBy,
  type Box,
  type Ellipse,
  type Segment,
} from './geometry.js';
import { nodeBox, type NodeBox } from './handles.js';
import type { CanvasNode } from './layout.js';
import { memoizedByIdentity } from './memoized.js';
import { controlPolygon } from './paths.js';
import { noteFrameOffset } from './tokens.js';

/** What a label is held clear of: boxes, ellipses and straight runs of line. */
export type Solids = {
  readonly boxes: Box[];
  readonly ellipses: readonly Ellipse[];
  readonly lines: readonly Segment[];
};

/**
 * The ellipse a process's glyph draws, filling its box in the node's own
 * coordinates, which is also the shape label placement charges a label for.
 */
export function processEllipse(size: Size): Ellipse {
  return {
    centre: { x: size.width / 2, y: size.height / 2 },
    radiusX: size.width / 2,
    radiusY: size.height / 2,
  };
}

/** {@link processEllipse} in diagram coordinates, for a placed process. */
export function placedProcessEllipse(box: NodeBox): Ellipse {
  const ellipse = processEllipse(box.size);
  return { ...ellipse, centre: shiftedBy(ellipse.centre, box.position) };
}

/**
 * The frame an out-of-scope note's glyph draws, its box grown by
 * `noteFrameOffset` on every side, or nothing for any other node. It is in
 * diagram coordinates unless a caller names the position the box sits at.
 */
export function noteFrame(
  node: CanvasNode,
  position: Point = node.position,
): Box | undefined {
  if (node.kind !== 'text' || !node.outOfScope) {
    return undefined;
  }
  const box = nodeBox({ position, size: node.size });
  return {
    minX: box.minX - noteFrameOffset,
    minY: box.minY - noteFrameOffset,
    maxX: box.maxX + noteFrameOffset,
    maxY: box.maxY + noteFrameOffset,
  };
}

/**
 * The shape a node's glyph draws, in diagram coordinates: a trust boundary's
 * outline as lines, since a label inside one is where it belongs, a process's
 * ellipse, an out-of-scope note's frame, and every other kind's box.
 */
export const nodeOutline = memoizedByIdentity((node: CanvasNode): Solids => {
  if (node.kind === 'boundary-box') {
    return { boxes: [], ellipses: [], lines: segmentsOfBox(nodeBox(node)) };
  }
  if (node.kind === 'boundary-curve') {
    return {
      boxes: [],
      ellipses: [],
      lines: segmentsOfPolyline(
        controlPolygon(node.waypoints).map((point) =>
          shiftedBy(point, node.position),
        ),
      ),
    };
  }
  if (node.kind === 'process') {
    return { boxes: [], ellipses: [placedProcessEllipse(node)], lines: [] };
  }
  return {
    boxes: [noteFrame(node) ?? nodeBox(node)],
    ellipses: [],
    lines: [],
  };
});

/** The box of a node's badge in diagram coordinates, or none. */
export const ownBadgeBox = memoizedByIdentity((node: CanvasNode): Box[] =>
  node.badge === undefined
    ? []
    : [badgeBox(placedBadgeAnchor(node), node.badge, badgeStackOf(node))],
);

/** Every node's outline and badge, with no lines of their own beyond those. */
export function elementSolids(nodes: readonly CanvasNode[]): Solids {
  const outlines = nodes.map(nodeOutline);
  return {
    boxes: [
      ...outlines.flatMap((outline) => outline.boxes),
      ...nodes.flatMap(ownBadgeBox),
    ],
    ellipses: outlines.flatMap((outline) => outline.ellipses),
    lines: [],
  };
}

/** Whether a box meets any of the solids. */
export function boxMeetsAny(box: Box, solids: Solids): boolean {
  return (
    solids.boxes.some((other) => boxesOverlap(box, other)) ||
    solids.ellipses.some((ellipse) => boxMeetsEllipse(box, ellipse)) ||
    solids.lines.some((line) => segmentMeetsBox(line, box))
  );
}
