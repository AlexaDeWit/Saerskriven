import type { ElementId, Point } from '@saerskriven/model';
import type { HandleSide, NodeBox } from './handles.js';
import { placedProcessEllipse } from './obstacles.js';

/**
 * Where an attached flow end sits along its side: `fraction` of the way from
 * the side's top or left end, and whether the element is drawn as an ellipse,
 * so the end meets the outline it draws rather than its box.
 */
export type SideSpread = {
  readonly fraction: number;
  readonly ellipse: boolean;
};

/**
 * The least room, in diagram units, between two spread ends and between an
 * end and a corner of its side. A side too short to give every end that much
 * draws all its ends at its middle.
 */
export const flowEndSpacing = 16;

/**
 * The point `spread` names on one side of a box, or the side's middle where
 * there is no spread. On an ellipse the fraction runs only along the side's
 * own arc, between the points where the outline meets the box's diagonals, so
 * ends on two sides that meet at a corner stay apart, and the point is where
 * the outline meets the line across the side there.
 */
export function pointOnSide(
  box: NodeBox,
  side: HandleSide,
  spread: SideSpread | undefined,
): Point {
  const fraction = spread?.fraction ?? 0.5;
  const { position, size } = box;
  const across = side === 'top' || side === 'bottom';
  const start = across ? position.x : position.y;
  const length = across ? size.width : size.height;
  const along =
    spread?.ellipse === true
      ? start + length / 2 + (fraction - 0.5) * arcSpan(length)
      : start + length * fraction;
  const depth = spread?.ellipse === true ? ellipseDepth(box, across, along) : 0;
  if (side === 'top') {
    return { x: along, y: position.y + depth };
  }
  if (side === 'bottom') {
    return { x: along, y: position.y + size.height - depth };
  }
  if (side === 'left') {
    return { x: position.x + depth, y: along };
  }
  return { x: position.x + size.width - depth, y: along };
}

/**
 * One attached flow end, as {@link spreadFlowEnds} reads it: the element and
 * side it is on, the point it heads toward, and the flow it belongs to and
 * which end of it.
 */
export type SpreadEnd = {
  readonly element: ElementId;
  readonly side: HandleSide;
  readonly toward: Point;
  readonly flow: ElementId;
  readonly end: 'source' | 'target';
};

/**
 * The spread of each end, in the order given. Ends that share one side of one
 * element are spaced evenly along it, ordered by the angle at which each
 * heads away from the side's middle, so ends heading down sit lower and ends
 * heading right sit further right. An end alone on its side, or on a side too
 * short for {@link flowEndSpacing}, gets no spread and is drawn at the middle.
 * On an ellipse the room is measured along the side's own arc.
 *
 * Ends with the same heading, such as a request and its reply between two
 * elements, follow their flows' ids, source before target, so the order the
 * model holds its flows in changes nothing.
 */
export function spreadFlowEnds(
  ends: readonly SpreadEnd[],
  boxes: ReadonlyMap<ElementId, NodeBox>,
  ellipses: ReadonlySet<ElementId>,
): (SideSpread | undefined)[] {
  const groups = new Map<string, number[]>();
  ends.forEach((end, index) => {
    const key = `${end.side} ${end.element}`;
    const members = groups.get(key);
    if (members === undefined) {
      groups.set(key, [index]);
    } else {
      members.push(index);
    }
  });
  const spreads: (SideSpread | undefined)[] = ends.map(() => undefined);
  for (const members of groups.values()) {
    const first = ends[members[0]];
    const box = boxes.get(first.element);
    const slots =
      box === undefined
        ? undefined
        : sideSlots(
            box,
            first.side,
            members.length,
            ellipses.has(first.element),
          );
    if (box === undefined || slots === undefined) {
      continue;
    }
    orderedOnSide(members, ends, box, first.side).forEach((member, rank) => {
      spreads[member] = slots[rank];
    });
  }
  return spreads;
}

/**
 * The spreads of `count` ends sharing one side of a box, from the side's top
 * or left end, or undefined where they share none: one end alone, or a side
 * too short to give each {@link flowEndSpacing}, draws them at its middle.
 */
export function sideSlots(
  box: NodeBox,
  side: HandleSide,
  count: number,
  ellipse: boolean,
): SideSpread[] | undefined {
  const length =
    side === 'top' || side === 'bottom' ? box.size.width : box.size.height;
  const span = ellipse ? arcSpan(length) : length;
  return count > 1 && span / (count + 1) >= flowEndSpacing
    ? Array.from({ length: count }, (_, rank) => ({
        fraction: (rank + 1) / (count + 1),
        ellipse,
      }))
    : undefined;
}

/**
 * The spread that puts an end on one side of a box at `along` on the axis the
 * side runs on, or undefined closer than {@link flowEndSpacing} to a corner.
 */
export function spreadAt(
  box: NodeBox,
  side: HandleSide,
  along: number,
  ellipse: boolean,
): SideSpread | undefined {
  const across = side === 'top' || side === 'bottom';
  const start = across ? box.position.x : box.position.y;
  const length = across ? box.size.width : box.size.height;
  const span = ellipse ? arcSpan(length) : length;
  const from = along - start - (length - span) / 2;
  return from < flowEndSpacing || span - from < flowEndSpacing
    ? undefined
    : { fraction: from / span, ellipse };
}

function arcSpan(length: number): number {
  return length / Math.SQRT2;
}

function orderedOnSide(
  members: readonly number[],
  ends: readonly SpreadEnd[],
  box: NodeBox,
  side: HandleSide,
): number[] {
  const middle = pointOnSide(box, side, undefined);
  const keyed = members.map((index) => ({
    index,
    angle: headingAngle(ends[index].toward, middle, side),
  }));
  keyed.sort(
    (one, other) =>
      one.angle - other.angle ||
      inFlowOrder(ends[one.index], ends[other.index]),
  );
  return keyed.map(({ index }) => index);
}

function headingAngle(toward: Point, middle: Point, side: HandleSide): number {
  const x = toward.x - middle.x;
  const y = toward.y - middle.y;
  if (side === 'top') {
    return Math.atan2(x, -y);
  }
  if (side === 'bottom') {
    return Math.atan2(x, y);
  }
  return side === 'left' ? Math.atan2(y, -x) : Math.atan2(y, x);
}

function inFlowOrder(one: SpreadEnd, other: SpreadEnd): number {
  if (one.flow !== other.flow) {
    return one.flow < other.flow ? -1 : 1;
  }
  return one.end === other.end ? 0 : one.end === 'source' ? -1 : 1;
}

function ellipseDepth(box: NodeBox, across: boolean, along: number): number {
  const { centre, radiusX, radiusY } = placedProcessEllipse(box);
  const radiusAlong = across ? radiusX : radiusY;
  const radiusAcross = across ? radiusY : radiusX;
  if (radiusAlong === 0) {
    return 0;
  }
  const offset = (along - (across ? centre.x : centre.y)) / radiusAlong;
  const reach = Math.sqrt(Math.max(0, 1 - offset * offset));
  return radiusAcross * (1 - reach);
}
