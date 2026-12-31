import type { Point } from '@saerskriven/model';
import { nearestOnSegment, squaredDistance } from './vectors.js';

/** An axis-aligned box, as the low and high bound on each axis. */
export type Box = {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
};

/**
 * An ellipse whose axes run along x and y, as the point it is centred on and
 * its radius along each axis.
 */
export type Ellipse = {
  readonly centre: Point;
  readonly radiusX: number;
  readonly radiusY: number;
};

/** A straight run between two points, the piece every drawn line is made of. */
export type Segment = {
  readonly from: Point;
  readonly to: Point;
};

/**
 * The smallest box holding the given points, or nothing where there are
 * none, which is what a run of text wrapping to no line at all gives.
 */
export function boxOfPoints(points: readonly Point[]): Box | undefined {
  if (points.length === 0) {
    return undefined;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return { minX, minY, maxX, maxY };
}

/** The straight runs between the given points, in the order they are given. */
export function segmentsOfPolyline(points: readonly Point[]): Segment[] {
  return points
    .slice(0, -1)
    .map((from, index) => ({ from, to: points[index + 1] }));
}

/** The four sides of a box, as straight runs from its top-left corner. */
export function segmentsOfBox(box: Box): Segment[] {
  return segmentsOfPolyline([
    { x: box.minX, y: box.minY },
    { x: box.maxX, y: box.minY },
    { x: box.maxX, y: box.maxY },
    { x: box.minX, y: box.maxY },
    { x: box.minX, y: box.minY },
  ]);
}

/** The box reaching a half width and a half height either side of a centre. */
export function boxAround(
  centre: Point,
  halfWidth: number,
  halfHeight: number,
): Box {
  return {
    minX: centre.x - halfWidth,
    minY: centre.y - halfHeight,
    maxX: centre.x + halfWidth,
    maxY: centre.y + halfHeight,
  };
}

/** The four corners of a box, from its top-left corner clockwise. */
export function cornersOfBox(box: Box): Point[] {
  return [
    { x: box.minX, y: box.minY },
    { x: box.maxX, y: box.minY },
    { x: box.maxX, y: box.maxY },
    { x: box.minX, y: box.maxY },
  ];
}

/** The given point moved by the given offset. */
export function shiftedBy(point: Point, offset: Point): Point {
  return { x: point.x + offset.x, y: point.y + offset.y };
}

/** Whether two canvas coordinates differ by no more than the rounding of the arithmetic that produced them. */
export function sameCoordinate(one: number, other: number): boolean {
  return Math.abs(one - other) <= coordinateTolerance;
}

/** How far apart two canvas coordinates may be and still be one. */
export const coordinateTolerance = 1e-6;

/** Whether two points are one, by {@link sameCoordinate} on each axis. */
export function samePoint(one: Point, other: Point): boolean {
  return sameCoordinate(one.x, other.x) && sameCoordinate(one.y, other.y);
}

/**
 * The points a line of horizontal and vertical runs turns at, with its two
 * ends, each once.
 */
export function turningPoints(points: readonly Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    let last = kept.at(-1);
    let before = kept.at(-2);
    while (
      last !== undefined &&
      before !== undefined &&
      !samePoint(last, point) &&
      ((sameCoordinate(before.x, last.x) && sameCoordinate(last.x, point.x)) ||
        (sameCoordinate(before.y, last.y) && sameCoordinate(last.y, point.y)))
    ) {
      kept.pop();
      last = before;
      before = kept.at(-2);
    }
    if (last === undefined || !samePoint(last, point)) {
      kept.push(point);
    }
  }
  return kept;
}

/**
 * Whether two lines of horizontal and vertical runs meet anywhere, or come
 * within `gap` of each other on both axes.
 */
export function rightAngledLinesMeet(
  one: readonly Point[],
  other: readonly Point[],
  gap = 0,
): boolean {
  const reach = gap + coordinateTolerance;
  return one
    .slice(1)
    .some((to, at) =>
      other
        .slice(1)
        .some(
          (end, index) =>
            stretchesMeet(one[at].x, to.x, other[index].x, end.x, reach) &&
            stretchesMeet(one[at].y, to.y, other[index].y, end.y, reach),
        ),
    );
}

function stretchesMeet(
  from: number,
  to: number,
  start: number,
  end: number,
  reach: number,
): boolean {
  return (
    Math.min(from, to) <= Math.max(start, end) + reach &&
    Math.min(start, end) <= Math.max(from, to) + reach
  );
}

/** `box` with `by` added on every side. */
export function grownBox({ minX, minY, maxX, maxY }: Box, by: number): Box {
  return {
    minX: minX - by,
    minY: minY - by,
    maxX: maxX + by,
    maxY: maxY + by,
  };
}

/** Whether two boxes share any area, an edge or a corner. */
export function boxesOverlap(one: Box, other: Box): boolean {
  return (
    one.minX <= other.maxX &&
    other.minX <= one.maxX &&
    one.minY <= other.maxY &&
    other.minY <= one.maxY
  );
}

/** Whether two boxes share some area. Boxes that only touch do not. */
export function boxesShareArea(one: Box, other: Box): boolean {
  return (
    one.minX < other.maxX &&
    other.minX < one.maxX &&
    one.minY < other.maxY &&
    other.minY < one.maxY
  );
}

/** Whether `inner` lies wholly inside `outer`, its edges included. */
export function boxHolds(outer: Box, inner: Box): boolean {
  return (
    outer.minX <= inner.minX &&
    inner.maxX <= outer.maxX &&
    outer.minY <= inner.minY &&
    inner.maxY <= outer.maxY
  );
}

/**
 * Whether some straight run of the line through `points` passes through the
 * inside of `box`. A line that only touches its edge does not.
 */
export function lineEntersBox(points: readonly Point[], box: Box): boolean {
  return points
    .slice(1)
    .some((to, index) => segmentEntersBox(points[index], to, box));
}

function segmentEntersBox(from: Point, to: Point, box: Box): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const limits: readonly (readonly [number, number])[] = [
    [-dx, from.x - box.minX],
    [dx, box.maxX - from.x],
    [-dy, from.y - box.minY],
    [dy, box.maxY - from.y],
  ];
  let enter = 0;
  let leave = 1;
  for (const [p, q] of limits) {
    if (p === 0) {
      if (q <= 0) {
        return false;
      }
    } else {
      const t = q / p;
      if (p < 0) {
        enter = Math.max(enter, t);
      } else {
        leave = Math.min(leave, t);
      }
    }
  }
  return enter < leave;
}

/**
 * Whether a box shares any point with an ellipse, its edge and the ellipse's
 * own included. Measuring each axis in its own radius turns the ellipse into
 * a unit circle and leaves the box a box, so the point of the box nearest the
 * centre decides it, which is the centre itself where the centre lies inside.
 */
export function boxMeetsEllipse(box: Box, ellipse: Ellipse): boolean {
  const nearestX = Math.min(Math.max(ellipse.centre.x, box.minX), box.maxX);
  const nearestY = Math.min(Math.max(ellipse.centre.y, box.minY), box.maxY);
  const x = (nearestX - ellipse.centre.x) / ellipse.radiusX;
  const y = (nearestY - ellipse.centre.y) / ellipse.radiusY;
  return x * x + y * y <= 1;
}

/**
 * Whether a straight run touches a box: it crosses, ends inside, or lies
 * along it. The three axes that can separate the pair are tested, the box's
 * two and the run's own normal, so a diagonal passing outside a corner reads
 * as clear. A run of no length is the point it stands at.
 */
export function segmentMeetsBox(segment: Segment, box: Box): boolean {
  if (
    Math.min(segment.from.x, segment.to.x) > box.maxX ||
    Math.max(segment.from.x, segment.to.x) < box.minX ||
    Math.min(segment.from.y, segment.to.y) > box.maxY ||
    Math.max(segment.from.y, segment.to.y) < box.minY
  ) {
    return false;
  }
  const normalX = segment.from.y - segment.to.y;
  const normalY = segment.to.x - segment.from.x;
  const at = (x: number, y: number): number =>
    normalX * (x - segment.from.x) + normalY * (y - segment.from.y);
  const topLeft = at(box.minX, box.minY);
  const topRight = at(box.maxX, box.minY);
  const bottomRight = at(box.maxX, box.maxY);
  const bottomLeft = at(box.minX, box.maxY);
  return (
    Math.min(topLeft, topRight, bottomRight, bottomLeft) <= 0 &&
    Math.max(topLeft, topRight, bottomRight, bottomLeft) >= 0
  );
}

/**
 * How far apart a box and a straight run lie at their nearest, zero where
 * they meet. Measured with correctly rounded roots, so every engine agrees.
 */
export function boxSegmentGap(box: Box, segment: Segment): number {
  if (segmentMeetsBox(segment, box)) {
    return 0;
  }
  return Math.min(
    pointBoxGap(segment.from, box),
    pointBoxGap(segment.to, box),
    ...cornersOfBox(box).map((corner) =>
      Math.sqrt(squaredDistance(corner, nearestOnSegment(segment, corner).at)),
    ),
  );
}

function pointBoxGap(point: Point, box: Box): number {
  const x = Math.max(box.minX - point.x, 0, point.x - box.maxX);
  const y = Math.max(box.minY - point.y, 0, point.y - box.maxY);
  return Math.sqrt(x * x + y * y);
}
