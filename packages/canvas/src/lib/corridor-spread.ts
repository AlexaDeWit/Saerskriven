import type { ElementId, Point } from '@saerskriven/model';
import { boxesCrossed, nearby, type BoxIndex } from './box-index.js';
import { flowEndSpacing } from './flow-spread.js';
import {
  coordinateTolerance,
  sameCoordinate,
  turningPoints,
} from './geometry.js';

/** How far a route keeps from a box, and from a route beside it. */
export const routeClearance = flowEndSpacing;

const nudgeMargin = flowEndSpacing / 2;

const nudgeRounds = 4;

type Run = {
  readonly line: number;
  readonly first: number;
  readonly last: number;
  readonly across: boolean;
  readonly at: number;
  readonly low: number;
  readonly high: number;
  readonly fixed: boolean;
};

/**
 * The right-angled `lines` with the runs that share a corridor moved apart,
 * up to {@link routeClearance} from one another and as far as the boxes beside
 * the corridor allow. The first and last run of a line stay where they are,
 * and a line the move would take into a box it kept clear of keeps its place.
 * Points a line does not turn at are left out.
 */
export function spreadCorridors(
  lines: readonly (readonly Point[])[],
  boxes: BoxIndex,
): Point[][] {
  const simple = lines.map(turningPoints);
  const through = new Map<number, Set<ElementId>>();
  const runs = simple.flatMap((line, index) => runsOf(line, index));
  const strays = (line: readonly Point[], index: number): boolean => {
    const points = turningPoints(line);
    if (
      !points
        .slice(1)
        .every(
          (point, at) =>
            sameCoordinate(point.x, points[at].x) ||
            sameCoordinate(point.y, points[at].y),
        )
    ) {
      return true;
    }
    if (
      line.length === simple[index].length &&
      line.every(
        (point, at) =>
          point.x === simple[index][at].x && point.y === simple[index][at].y,
      )
    ) {
      return false;
    }
    const before = through.get(index) ?? boxesCrossed(simple[index], boxes);
    through.set(index, before);
    return [...boxesCrossed(points, boxes)].some((id) => !before.has(id));
  };
  const kept = new Set<number>();
  let moved = simple;
  for (let round = 0; round < nudgeRounds; round += 1) {
    moved = spread(simple, runs, boxes, kept);
    const strayed = moved.flatMap((line, index) =>
      !kept.has(index) && strays(line, index) ? [index] : [],
    );
    if (strayed.length === 0) {
      return moved;
    }
    for (const index of strayed) {
      kept.add(index);
    }
  }
  return moved.map((line, index) =>
    strays(line, index) ? simple[index] : line,
  );
}

function spread(
  simple: readonly (readonly Point[])[],
  allRuns: readonly Run[],
  boxes: BoxIndex,
  kept: ReadonlySet<number>,
): Point[][] {
  const runs = allRuns.map((run) =>
    kept.has(run.line) && !run.fixed ? { ...run, fixed: true } : run,
  );
  const placed = new Map<Run, number>();
  for (const across of [true, false]) {
    for (const group of clustered(
      runs.filter((run) => run.across === across),
    )) {
      if (group.length > 1 && group.some((run) => !run.fixed)) {
        spaced(group, simple, boxes, placed);
      }
    }
  }
  const byLine = new Map<number, Run[]>();
  for (const run of runs) {
    if (placed.has(run)) {
      const onLine = byLine.get(run.line);
      if (onLine === undefined) {
        byLine.set(run.line, [run]);
      } else {
        onLine.push(run);
      }
    }
  }
  return simple.map((line, index) => {
    const moved = line.map((point) => ({ ...point }));
    for (const run of byLine.get(index) ?? []) {
      const at = placed.get(run);
      if (at === undefined) {
        continue;
      }
      for (let point = run.first; point <= run.last; point += 1) {
        moved[point] = run.across
          ? { x: moved[point].x, y: at }
          : { x: at, y: moved[point].y };
      }
    }
    return moved;
  });
}

function runsOf(line: readonly Point[], index: number): Run[] {
  return line.slice(1).flatMap((end, at): Run[] => {
    const start = line[at];
    const across = sameCoordinate(start.y, end.y);
    if (!across && !sameCoordinate(start.x, end.x)) {
      return [];
    }
    return [
      {
        line: index,
        first: at,
        last: at + 1,
        across,
        at: across ? start.y : start.x,
        low: across ? Math.min(start.x, end.x) : Math.min(start.y, end.y),
        high: across ? Math.max(start.x, end.x) : Math.max(start.y, end.y),
        fixed: at === 0 || at + 1 === line.length - 1,
      },
    ];
  });
}

function clustered(runs: readonly Run[]): Run[][] {
  const sorted = [...runs];
  sorted.sort((one, other) => one.at - other.at || one.low - other.low);
  const leader = sorted.map((_, index) => index);
  const find = (index: number): number => {
    let at = index;
    while (leader[at] !== at) {
      leader[at] = leader[leader[at]];
      at = leader[at];
    }
    return at;
  };
  const kept: number[] = [];
  sorted.forEach((run, index) => {
    const before = sorted[index - 1];
    if (
      before !== undefined &&
      before.at === run.at &&
      before.low === run.low &&
      before.high === run.high &&
      run.high - run.low > coordinateTolerance
    ) {
      leader[find(index)] = find(index - 1);
    } else {
      kept.push(index);
    }
  });
  kept.forEach((index, rank) => {
    const run = sorted[index];
    for (
      let next = rank + 1;
      next < kept.length && sorted[kept[next]].at - run.at < routeClearance;
      next += 1
    ) {
      const other = kept[next];
      const shared =
        Math.min(run.high, sorted[other].high) -
        Math.max(run.low, sorted[other].low);
      if (shared > coordinateTolerance) {
        leader[find(other)] = find(index);
      }
    }
  });
  const groups = new Map<number, Run[]>();
  sorted.forEach((run, index) => {
    const root = find(index);
    const group = groups.get(root);
    if (group === undefined) {
      groups.set(root, [run]);
    } else {
      group.push(run);
    }
  });
  return [...groups.values()];
}

function spaced(
  group: readonly Run[],
  lines: readonly (readonly Point[])[],
  boxes: BoxIndex,
  placed: Map<Run, number>,
): void {
  const beyond = routeClearance * 2 * group.length + nudgeMargin + 1;
  const rooms = new Map(group.map((run) => [run, roomOf(run, boxes, beyond)]));
  let lowest = Number.NEGATIVE_INFINITY;
  let highest = Number.POSITIVE_INFINITY;
  for (const [low, high] of rooms.values()) {
    lowest = Math.max(lowest, low);
    highest = Math.min(highest, high);
  }
  const ordered = [...group];
  ordered.sort(
    (one, other) =>
      turnOrder(one, other, lines) ||
      one.line - other.line ||
      one.first - other.first,
  );
  const anchor = Math.max(
    ordered.findIndex((run) => run.fixed),
    0,
  );
  const fixedAnchor = ordered[anchor].fixed;
  const centre = fixedAnchor ? anchor : (ordered.length - 1) / 2;
  const at = fixedAnchor
    ? ordered[anchor].at
    : group.reduce((sum, run) => sum + run.at, 0) / group.length;
  const below = centre;
  const above = ordered.length - 1 - centre;
  let spacing = routeClearance;
  if (below > 0) {
    spacing = Math.min(spacing, Math.max(at - lowest, 0) / below);
  }
  if (above > 0) {
    spacing = Math.min(spacing, Math.max(highest - at, 0) / above);
  }
  ordered.forEach((run, rank) => {
    const [low, high] = rooms.get(run) ?? [run.at, run.at];
    if (!run.fixed) {
      placed.set(
        run,
        Math.min(Math.max(at + (rank - centre) * spacing, low), high),
      );
    }
  });
}

function roomOf(
  run: Run,
  index: BoxIndex,
  beyond: number,
): readonly [number, number] {
  let low = Number.NEGATIVE_INFINITY;
  let high = Number.POSITIVE_INFINITY;
  const near = run.across
    ? nearby(index, {
        minX: run.low,
        minY: run.at - beyond,
        maxX: run.high,
        maxY: run.at + beyond,
      })
    : nearby(index, {
        minX: run.at - beyond,
        minY: run.low,
        maxX: run.at + beyond,
        maxY: run.high,
      });
  for (const box of near) {
    const from = run.across ? box.minX : box.minY;
    const to = run.across ? box.maxX : box.maxY;
    if (from >= run.high || to <= run.low) {
      continue;
    }
    const nearSide = run.across ? box.minY : box.minX;
    const far = run.across ? box.maxY : box.maxX;
    if (far <= run.at) {
      low = Math.max(low, far + nudgeMargin);
    } else if (nearSide >= run.at) {
      high = Math.min(high, nearSide - nudgeMargin);
    }
  }
  return [Math.min(low, run.at), Math.max(high, run.at)];
}

function turnOrder(
  one: Run,
  other: Run,
  lines: readonly (readonly Point[])[],
): number {
  if (Math.abs(one.low - other.low) > coordinateTolerance) {
    const inner = one.low > other.low ? one : other;
    const sign = turnAt(inner, inner.low, lines);
    return inner === one ? sign : -sign;
  }
  if (Math.abs(one.high - other.high) > coordinateTolerance) {
    const inner = one.high < other.high ? one : other;
    const sign = turnAt(inner, inner.high, lines);
    return inner === one ? sign : -sign;
  }
  return turnAt(one, one.low, lines) - turnAt(other, other.low, lines);
}

function turnAt(
  run: Run,
  along: number,
  lines: readonly (readonly Point[])[],
): number {
  const line = lines[run.line];
  const start = line[run.first];
  const coordinate = run.across ? start.x : start.y;
  const corner = sameCoordinate(coordinate, along) ? run.first : run.last;
  const neighbour =
    corner === run.first ? line[run.first - 1] : line[run.last + 1];
  if (neighbour === undefined) {
    return 0;
  }
  const value = run.across ? neighbour.y : neighbour.x;
  return value < run.at ? -1 : 1;
}
