import type { ElementId, Point, Side } from '@saerskriven/model';
import { boxesCrossed, type BoxIndex } from './box-index.js';
import { routeClearance } from './corridor-spread.js';
import {
  coordinateTolerance,
  sameCoordinate,
  turningPoints,
} from './geometry.js';

/** One end of a route on an element: the element and the side it leaves. */
export type RouteSide = {
  readonly element: ElementId;
  readonly side: Side;
};

/** A right-angled line with where its two ends are, an end on no element left out. */
export type SidedLine = {
  readonly line: readonly Point[];
  readonly source: RouteSide | undefined;
  readonly target: RouteSide | undefined;
};

/**
 * The lines of `routes` with the ones that join the same two sides of the same
 * two elements uncrossed. Two such lines turn in two corridors, and cross where
 * each turns in the one that suits the other, so each takes the other's way
 * between its own two ends, or, where they turn in one corridor and meet there,
 * one of them turns a clearance sooner or later. A pair keeps its lines where
 * neither parts them, either takes one into a box it kept clear of, or they
 * would cross more of the other lines, and more than twelve lines between the
 * same two sides are all left as they are.
 */
export function uncrossedTwins(
  routes: readonly SidedLine[],
  boxes: BoxIndex,
): (readonly Point[])[] {
  const lines = routes.map(({ line }) => line);
  const twins = new Map<string, number[]>();
  routes.forEach(({ source, target }, at) => {
    if (source !== undefined && target !== undefined) {
      const names = [sideName(source), sideName(target)];
      names.sort();
      const key = names.join(' ');
      twins.set(key, [...(twins.get(key) ?? []), at]);
    }
  });
  for (const group of twins.values()) {
    if (group.length > mostTwins) {
      continue;
    }
    for (const [rank, one] of group.entries()) {
      for (const other of group.slice(rank + 1)) {
        const parted = partedPair(routes, lines, one, other, boxes);
        if (parted !== undefined) {
          [lines[one], lines[other]] = parted;
        }
      }
    }
  }
  return lines;
}

const mostTwins = 12;

function sideName({ element, side }: RouteSide): string {
  return `${side} ${element}`;
}

type Pair = readonly [readonly Point[], readonly Point[]];

function partedPair(
  routes: readonly SidedLine[],
  lines: readonly (readonly Point[])[],
  one: number,
  other: number,
  boxes: BoxIndex,
): Pair | undefined {
  const [first, second] = [lines[one], lines[other]];
  if (!meet(first, second)) {
    return undefined;
  }
  const crossed = (pair: Pair): number =>
    pair.reduce(
      (total, line) =>
        total +
        lines.filter(
          (held, at) => at !== one && at !== other && meet(line, held),
        ).length,
      0,
    );
  const entered = (line: readonly Point[], held: readonly Point[]): boolean => {
    const before = boxesCrossed(held, boxes);
    return [...boxesCrossed(line, boxes)].some((id) => !before.has(id));
  };
  const opposed = routes[one].source?.element !== routes[other].source?.element;
  const choices: Pair[] = [
    [
      betweenItsEnds(routes[one], second, opposed),
      betweenItsEnds(routes[other], first, opposed),
    ],
    ...stepsAside(first).map((line): Pair => [line, second]),
    ...stepsAside(second).map((line): Pair => [first, line]),
  ];
  return choices.find(
    (pair) =>
      !meet(...pair) &&
      !entered(pair[0], first) &&
      !entered(pair[1], second) &&
      crossed(pair) <= crossed([first, second]),
  );
}

/**
 * `line` with the run between its two bends moved one clearance either way,
 * where it has two bends and stays a clearance from both ends. It parts two
 * lines whose runs meet end to end in one corridor.
 */
function stepsAside(line: readonly Point[]): (readonly Point[])[] {
  const way = turningPoints(line);
  if (way.length !== 4) {
    return [];
  }
  const [from, start, end, to] = way;
  const along = sameCoordinate(from.x, start.x) ? 'y' : 'x';
  return [routeClearance, -routeClearance].flatMap((step) => {
    const at = start[along] + step;
    const low = Math.min(from[along], to[along]) + routeClearance;
    const high = Math.max(from[along], to[along]) - routeClearance;
    return at < low || at > high
      ? []
      : [[from, { ...start, [along]: at }, { ...end, [along]: at }, to]];
  });
}

/** The way of `line` drawn from the ends of `route`: its first and last bends moved in line with them. */
function betweenItsEnds(
  { line: own, source, target }: SidedLine,
  line: readonly Point[],
  opposed: boolean,
): readonly Point[] {
  const way = turningPoints(line);
  if (opposed) {
    way.reverse();
  }
  const bends = way.slice(1, -1);
  const from = own[0];
  const to = own[own.length - 1];
  if (bends.length === 0 || source === undefined || target === undefined) {
    return own;
  }
  bends[0] = inLine(bends[0], from, source.side);
  bends[bends.length - 1] = inLine(bends[bends.length - 1], to, target.side);
  return [from, ...bends, to];
}

function inLine(bend: Point, end: Point, side: Side): Point {
  return side === 'top' || side === 'bottom'
    ? { x: end.x, y: bend.y }
    : { x: bend.x, y: end.y };
}

/** Whether two lines of horizontal and vertical runs meet anywhere. */
function meet(one: readonly Point[], other: readonly Point[]): boolean {
  return one
    .slice(1)
    .some((to, at) =>
      other
        .slice(1)
        .some(
          (end, index) =>
            reach(one[at].x, to.x, other[index].x, end.x) &&
            reach(one[at].y, to.y, other[index].y, end.y),
        ),
    );
}

function reach(from: number, to: number, start: number, end: number): boolean {
  return (
    Math.min(from, to) <= Math.max(start, end) + coordinateTolerance &&
    Math.min(start, end) <= Math.max(from, to) + coordinateTolerance
  );
}
