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
