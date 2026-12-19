import type { CanvasEdge, CanvasNode } from '@saerskriven/canvas';
import type { Point } from '@saerskriven/model';

/** An axis-aligned box, as a laid-out node gives its position and size. */
export type Box = {
  readonly position: Point;
  readonly size: CanvasNode['size'];
};

/** The points a laid-out flow is drawn through, from its source to its target. */
export function routeOf(edge: CanvasEdge): readonly Point[] {
  return [edge.source, ...edge.waypoints, edge.target];
}

/** Whether two boxes overlap. Boxes that only touch do not. */
export function overlap(first: Box, second: Box): boolean {
  return (
    first.position.x < second.position.x + second.size.width &&
    second.position.x < first.position.x + first.size.width &&
    first.position.y < second.position.y + second.size.height &&
    second.position.y < first.position.y + first.size.height
  );
}

/** Whether `inner` lies wholly inside `outer`, its edges included. */
export function inside(inner: Box, outer: Box): boolean {
  return (
    holds(outer, inner.position) &&
    holds(outer, {
      x: inner.position.x + inner.size.width,
      y: inner.position.y + inner.size.height,
    })
  );
}

/** Whether `point` lies in `box`, its edges included. */
export function holds(box: Box, point: Point): boolean {
  return (
    point.x >= box.position.x &&
    point.x <= box.position.x + box.size.width &&
    point.y >= box.position.y &&
    point.y <= box.position.y + box.size.height
  );
}

/**
 * Whether some segment of `route` runs through the inside of `box`. A route
 * that only touches its edge does not.
 */
export function crosses(route: readonly Point[], box: Box): boolean {
  return route
    .slice(1)
    .some((end, index) => segmentEnters(route[index] ?? end, end, box));
}

/**
 * Whether the polylines `first` and `second` cross: some segment of one
 * meets some segment of the other, touching included.
 */
export function polylinesMeet(
  first: readonly Point[],
  second: readonly Point[],
): boolean {
  return first
    .slice(1)
    .some((end, index) =>
      second
        .slice(1)
        .some((otherEnd, otherIndex) =>
          segmentsMeet(
            first[index] ?? end,
            end,
            second[otherIndex] ?? otherEnd,
            otherEnd,
          ),
        ),
    );
}

/**
 * Whether two drawn routes cross: some segment of one meets some segment of
 * the other, a touch and a stretch run along together included, anywhere but
 * at a point where both routes end, such as two flows drawn from the same
 * point of one element, and along the stretch both run together from such a
 * point up to where they part, such as two flows that leave one point of a
 * side too short to spread them and turn off apart. Routes that run together
 * to where one of them ends do not part, and cross.
 */
export function routesCross(
  one: readonly Point[],
  another: readonly Point[],
): boolean {
  const [first, second] = parted(one, another);
  const ends = [first[0], first.at(-1)].filter(
    (point): point is Point =>
      point !== undefined &&
      [second[0], second.at(-1)].some(
        (other) => other !== undefined && samePoint(point, other),
      ),
  );
  return first
    .slice(1)
    .some((end, index) =>
      second
        .slice(1)
        .some((otherEnd, otherIndex) =>
          segmentsCross(
            first[index] ?? end,
            end,
            second[otherIndex] ?? otherEnd,
            otherEnd,
            ends,
          ),
        ),
    );
}

function parted(
  first: readonly Point[],
  second: readonly Point[],
): readonly [readonly Point[], readonly Point[]] {
  let one = first;
  let other = second;
  for (const [flipOne, flipOther] of [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ] as const) {
    const start = flipOne ? one.at(-1) : one[0];
    const otherStart = flipOther ? other.at(-1) : other[0];
    if (
      start !== undefined &&
      otherStart !== undefined &&
      samePoint(start, otherStart)
    ) {
      const turnedOne = flipOne ? backwards(one) : one;
      const turnedOther = flipOther ? backwards(other) : other;
      const [keptOne, keptOther] = partedFromStart(turnedOne, turnedOther);
      one = flipOne ? backwards(keptOne) : keptOne;
      other = flipOther ? backwards(keptOther) : keptOther;
    }
  }
  return [one, other];
}

function backwards(points: readonly Point[]): Point[] {
  return points.map((_, index) => points[points.length - 1 - index]);
}

function partedFromStart(
  first: readonly Point[],
  second: readonly Point[],
): readonly [readonly Point[], readonly Point[]] {
  let one = first;
  let other = second;
  for (;;) {
    const [start, end] = one;
    const [, otherEnd] = other;
    if (start === undefined || end === undefined || otherEnd === undefined) {
      return [first, second];
    }
    if (!sameHeading(start, end, otherEnd)) {
      return [one, other];
    }
    const reach = distance(start, end);
    const otherReach = distance(start, otherEnd);
    if (Math.abs(reach - otherReach) <= pointTolerance) {
      one = one.slice(1);
      other = other.slice(1);
    } else if (reach < otherReach) {
      one = one.slice(1);
      other = [end, ...other.slice(1)];
    } else {
      one = [otherEnd, ...one.slice(1)];
      other = other.slice(1);
    }
  }
}

function sameHeading(from: Point, to: Point, other: Point): boolean {
  const ahead = { x: to.x - from.x, y: to.y - from.y };
  const otherAhead = { x: other.x - from.x, y: other.y - from.y };
  const across = ahead.x * otherAhead.y - ahead.y * otherAhead.x;
  const along = ahead.x * otherAhead.x + ahead.y * otherAhead.y;
  return (
    along > 0 &&
    Math.abs(across) <=
      pointTolerance * distance(from, to) * distance(from, other)
  );
}

function distance(one: Point, other: Point): number {
  return Math.hypot(other.x - one.x, other.y - one.y);
}

function segmentsCross(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  ends: readonly Point[],
): boolean {
  if (!segmentsMeet(a, b, c, d)) {
    return false;
  }
  const met = meetingPoint(a, b, c, d);
  return met === undefined || !ends.some((end) => samePoint(end, met));
}

function meetingPoint(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
): Point | undefined {
  const across = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (across !== 0) {
    const along =
      ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / across;
    return { x: a.x + along * (b.x - a.x), y: a.y + along * (b.y - a.y) };
  }
  const shared = [a, b, c, d].filter(
    (point) => onSegment(a, point, b) && onSegment(c, point, d),
  );
  const [first] = shared;
  return first !== undefined && shared.every((point) => samePoint(point, first))
    ? first
    : undefined;
}

function samePoint(one: Point, other: Point): boolean {
  return (
    Math.abs(one.x - other.x) <= pointTolerance &&
    Math.abs(one.y - other.y) <= pointTolerance
  );
}

const pointTolerance = 1e-6;

function segmentEnters(from: Point, to: Point, box: Box): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const limits: readonly (readonly [number, number])[] = [
    [-dx, from.x - box.position.x],
    [dx, box.position.x + box.size.width - from.x],
    [-dy, from.y - box.position.y],
    [dy, box.position.y + box.size.height - from.y],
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

function segmentsMeet(a: Point, b: Point, c: Point, d: Point): boolean {
  const first = turn(a, b, c);
  const second = turn(a, b, d);
  const third = turn(c, d, a);
  const fourth = turn(c, d, b);
  if (first !== second && third !== fourth) {
    return true;
  }
  return (
    (first === 0 && onSegment(a, c, b)) ||
    (second === 0 && onSegment(a, d, b)) ||
    (third === 0 && onSegment(c, a, d)) ||
    (fourth === 0 && onSegment(c, b, d))
  );
}

function turn(a: Point, b: Point, c: Point): number {
  return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
}

function onSegment(from: Point, point: Point, to: Point): boolean {
  return (
    Math.min(from.x, to.x) <= point.x &&
    point.x <= Math.max(from.x, to.x) &&
    Math.min(from.y, to.y) <= point.y &&
    point.y <= Math.max(from.y, to.y)
  );
}
