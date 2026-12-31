import type { ElementId, Point } from '@saerskriven/model';
import { boxesCrossed, type BoxIndex } from './box-index.js';
import { routeClearance } from './corridor-spread.js';
import { smallStep } from './edge-spread.js';
import {
  boxesOverlap,
  boxOfPoints,
  grownBox,
  rightAngledLinesMeet,
  sameCoordinate,
  turningPoints,
  type Box,
} from './geometry.js';

const room = routeClearance / 2;

/**
 * The right-angled `lines` without the steps aside of less than
 * {@link smallStep} they take between two runs in one direction: one of the
 * two runs moves in line with the other. The first and last run of a line stay
 * where they are, so a step between the two stays too. A line also keeps a step
 * where neither run can move without entering a box or meeting a line it was
 * clear of, or coming closer to one than half of {@link routeClearance}.
 */
export function withoutSmallSteps(
  lines: readonly (readonly Point[])[],
  boxes: BoxIndex,
): (readonly Point[])[] {
  const drawn = lines.map(tracedLine);
  drawn.forEach((_, at) => {
    for (;;) {
      const next = straighter(drawn[at].points).find((points) =>
        keepsClear(tracedLine(points), drawn[at], at, drawn, boxes),
      );
      if (next === undefined) {
        return;
      }
      drawn[at] = tracedLine(next);
    }
  });
  return drawn.map(({ points }) => points);
}

/** The points a line turns at, and the box around them. */
export type TracedLine = {
  readonly points: readonly Point[];
  readonly around: Box;
};

/** `line` as {@link keepsClear} compares it. */
export function tracedLine(line: readonly Point[]): TracedLine {
  const points = turningPoints(line);
  return {
    points,
    around: boxOfPoints(points) ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  };
}

/**
 * Whether `next` can take the place of `held` as the line at `at` of `lines`:
 * it enters no box and meets no other line that one kept clear of, nor comes
 * closer to one than half of {@link routeClearance} where that one did not. The
 * elements of `ends` are its own, which a straight line cannot run through,
 * though it enters the box of a process to reach the outline.
 */
export function keepsClear(
  next: TracedLine,
  held: TracedLine,
  at: number,
  lines: readonly TracedLine[],
  boxes: BoxIndex,
  ends: readonly (ElementId | undefined)[] = [],
): boolean {
  const beside = lines.filter(
    (other, index) => index !== at && comesNear(next, other, room),
  );
  return [0, room].every((gap) => {
    const entered = boxesNear(held.points, boxes, gap);
    return (
      [...boxesNear(next.points, boxes, gap)].every(
        (id) => entered.has(id) || ends.includes(id),
      ) &&
      beside.every(
        (other) => !comesNear(next, other, gap) || comesNear(held, other, gap),
      )
    );
  });
}

function boxesNear(
  points: readonly Point[],
  boxes: BoxIndex,
  gap: number,
): ReadonlySet<ElementId> {
  if (gap === 0) {
    return boxesCrossed(points, boxes);
  }
  return new Set(
    points.slice(1).flatMap((to, index) => {
      const from = points[index];
      const aside = sameCoordinate(from.y, to.y)
        ? { x: 0, y: gap }
        : { x: gap, y: 0 };
      return [-1, 1].flatMap((way) => [
        ...boxesCrossed(
          [from, to].map(({ x, y }) => ({
            x: x + way * aside.x,
            y: y + way * aside.y,
          })),
          boxes,
        ),
      ]);
    }),
  );
}

function comesNear(one: TracedLine, other: TracedLine, gap: number): boolean {
  return (
    boxesOverlap(grownBox(one.around, gap), other.around) &&
    rightAngledLinesMeet(one.points, other.points, gap)
  );
}

/** `points` with its first small step taken out, by each run that can move. */
function straighter(points: readonly Point[]): (readonly Point[])[] {
  return points.flatMap((start, at) => {
    const end = points[at + 1];
    if (at === 0 || at + 2 >= points.length || !stepsAside(points, at)) {
      return [];
    }
    return [
      ...(at + 3 < points.length ? movedRun(points, at + 1, start) : []),
      ...(at > 1 ? movedRun(points, at - 1, end) : []),
    ];
  });
}

/** Whether the run from the point at `at` is a small step between two runs in one direction. */
function stepsAside(points: readonly Point[], at: number): boolean {
  const [before, start, end, after] = points.slice(at - 1, at + 3);
  const along = sameCoordinate(start.y, end.y) ? 'y' : 'x';
  return (
    Math.abs(start.x - end.x) + Math.abs(start.y - end.y) < smallStep &&
    (start[along] - before[along]) * (after[along] - end[along]) > 0
  );
}

/**
 * `points` with the run from the point at `from` moved in line with `onto`,
 * or none where that would turn a run beside it around, or leave one that
 * ends on an element shorter than {@link routeClearance}.
 */
function movedRun(
  points: readonly Point[],
  from: number,
  onto: Point,
): (readonly Point[])[] {
  const across = sameCoordinate(points[from].y, points[from + 1].y) ? 'y' : 'x';
  const moved = points.map((point, at) =>
    at === from || at === from + 1
      ? { ...point, [across]: onto[across] }
      : point,
  );
  const kept = [from - 1, from + 1].every((at) => {
    const before = points[at + 1][across] - points[at][across];
    const after = moved[at + 1][across] - moved[at][across];
    const least =
      at === 0 || at + 2 === points.length
        ? Math.min(routeClearance, Math.abs(before))
        : 0;
    return before * after >= 0 && Math.abs(after) >= least;
  });
  return kept ? [moved] : [];
}
