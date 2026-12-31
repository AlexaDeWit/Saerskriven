import type { ElementId, Point } from '@saerskriven/model';
import {
  flowEndSpacing,
  pointOnSide,
  spreadAt,
  spreadFlowEnds,
  type SideSpread,
  type SpreadEnd,
} from './flow-spread.js';
import {
  centreOf,
  oppositeSide,
  type HandleSide,
  type NodeBox,
} from './handles.js';
import type { CanvasEdgeGeometry } from './layout.js';

/**
 * The flows with every attached end placed by {@link spreadFlowEnds}: spread
 * along its side where it shares the side, and at the side's middle where it
 * does not. An end heads toward the waypoint beside it, or toward the other
 * end: the middle of the side that end is attached to, or the centre of its
 * box where that side is not known. The ends that share a side then trade
 * places, one side at a time and until no trade helps, wherever a trade makes
 * the flows shorter in all, so no two flows that share a side cross. The two
 * ends of a flow that leaves and comes back to the same side keep their
 * places. Last, the two ends of a flow with no bends whose sides the model
 * pins and that face each other come in line where they are less than
 * {@link smallStep} out of it, so the flow runs straight. A flow whose ends
 * stay where they are comes back as the object it was, so a caller can tell
 * the flows the spread moved.
 */
export function spreadEdges(
  edges: readonly CanvasEdgeGeometry[],
  boxes: ReadonlyMap<ElementId, NodeBox>,
  ellipses: ReadonlySet<ElementId>,
): CanvasEdgeGeometry[] {
  const ends = edges.flatMap((edge, index) =>
    flowEnds.flatMap((end): (SpreadEnd & { readonly index: number })[] => {
      const { element, side } = endOf(edge, end);
      return element === undefined || side === undefined
        ? []
        : [
            {
              element,
              side,
              toward: headingOf(edge, end, boxes),
              flow: edge.id,
              end,
              index,
            },
          ];
    }),
  );
  const spreads = linedUp(
    edges,
    ends,
    shortened(edges, ends, spreadFlowEnds(ends, boxes, ellipses), boxes),
    boxes,
    ellipses,
  );
  const spread = [...edges];
  ends.forEach(({ element, side, end, index }, at) => {
    const box = boxes.get(element);
    if (box !== undefined) {
      spread[index] = placed(spread[index], end, box, side, spreads[at]);
    }
  });
  return spread;
}

const flowEnds = ['source', 'target'] as const;

/**
 * A step aside shorter than this, in diagram units, reads as a slip of the
 * hand, so a routed flow runs on in line instead where it can.
 */
export const smallStep = 10;

type IndexedEnd = SpreadEnd & { readonly index: number };

const largestRound = 16;

/**
 * `spreads` with one end of each bendless flow that is all but straight moved
 * along its side, level with the other. The end that moves is the one on the
 * element whose id sorts last, so that a flow and its reply move alike, or the
 * other where that one has no room: it stays {@link flowEndSpacing} from the
 * corners of its side and the other ends there. A flow without the room is
 * tried again once another has moved. Boxes the flow may then run through are
 * not looked at, which {@link routeFlows} does for its routes.
 */
function linedUp(
  edges: readonly CanvasEdgeGeometry[],
  ends: readonly IndexedEnd[],
  spreads: readonly (SideSpread | undefined)[],
  boxes: ReadonlyMap<ElementId, NodeBox>,
  ellipses: ReadonlySet<ElementId>,
): readonly (SideSpread | undefined)[] {
  const pairs = nearlyStraight(edges, ends, spreads, boxes);
  if (pairs.length === 0) {
    return spreads;
  }
  const moved = [...spreads];
  const onSide = new Map<string, number[]>();
  ends.forEach(({ element, side }, place) => {
    const key = `${side} ${element}`;
    onSide.set(key, [...(onSide.get(key) ?? []), place]);
  });
  const alongOf = (place: number): number | undefined => {
    const { element, side } = ends[place];
    const box = boxes.get(element);
    return box === undefined
      ? undefined
      : pointOnSide(box, side, moved[place])[alongSide(side)];
  };
  const lined = ([place, other]: readonly [number, number]): boolean => {
    const { element, side } = ends[place];
    const box = boxes.get(element);
    const level = alongOf(other);
    if (box === undefined || level === undefined) {
      return false;
    }
    const spread = spreadAt(box, side, level, ellipses.has(element));
    const crowded = (onSide.get(`${side} ${element}`) ?? []).some(
      (beside) =>
        beside !== place &&
        Math.abs((alongOf(beside) ?? level) - level) < flowEndSpacing,
    );
    if (spread === undefined || crowded) {
      return false;
    }
    moved[place] = spread;
    return true;
  };
  let left = pairs;
  let before: number;
  do {
    before = left.length;
    left = left.filter(
      ([place, other]) => !lined([place, other]) && !lined([other, place]),
    );
  } while (left.length < before);
  return moved;
}

/**
 * The two ends of each flow {@link linedUp} moves one of, that one first, in
 * the order of the flows' ids.
 */
function nearlyStraight(
  edges: readonly CanvasEdgeGeometry[],
  ends: readonly IndexedEnd[],
  spreads: readonly (SideSpread | undefined)[],
  boxes: ReadonlyMap<ElementId, NodeBox>,
): (readonly [number, number])[] {
  const pairs: (readonly [number, number])[] = [];
  ends.forEach((source, place) => {
    const target = ends.at(place + 1);
    const edge = edges[source.index];
    if (
      source.end !== 'source' ||
      target?.index !== source.index ||
      edge.waypoints.length > 0 ||
      edge.sourcePin === undefined ||
      edge.targetPin === undefined ||
      oppositeSide[source.side] !== target.side
    ) {
      return;
    }
    const from = boxes.get(source.element);
    const to = boxes.get(target.element);
    if (from === undefined || to === undefined) {
      return;
    }
    const start = pointOnSide(from, source.side, spreads[place]);
    const end = pointOnSide(to, target.side, spreads[place + 1]);
    const along = alongSide(source.side);
    const across = along === 'x' ? 'y' : 'x';
    const outward =
      source.side === 'right' || source.side === 'bottom' ? 1 : -1;
    const step = Math.abs(start[along] - end[along]);
    if (
      step > 0 &&
      step < smallStep &&
      (end[across] - start[across]) * outward > 0
    ) {
      pairs.push(
        source.element > target.element
          ? [place, place + 1]
          : [place + 1, place],
      );
    }
  });
  pairs.sort(([one], [other]) => (ends[one].flow < ends[other].flow ? -1 : 1));
  return pairs;
}

function alongSide(side: HandleSide): 'x' | 'y' {
  return side === 'top' || side === 'bottom' ? 'x' : 'y';
}

function shortened(
  edges: readonly CanvasEdgeGeometry[],
  ends: readonly IndexedEnd[],
  first: readonly (SideSpread | undefined)[],
  boxes: ReadonlyMap<ElementId, NodeBox>,
): (SideSpread | undefined)[] {
  const spreads = [...first];
  const at = new Map(
    ends.map((end, place) => [`${end.flow} ${end.end}`, place]),
  );
  const groups = new Map<string, number[]>();
  ends.forEach((end, place) => {
    if (spreads[place] !== undefined) {
      const key = `${end.element} ${end.side}`;
      groups.set(key, [...(groups.get(key) ?? []), place]);
    }
  });
  const keys = [...groups.keys()];
  keys.sort();
  const named = (place: number): string =>
    `${ends[place].flow} ${ends[place].end}`;
  for (const members of groups.values()) {
    members.sort((one, other) =>
      named(one) === named(other) ? 0 : named(one) < named(other) ? -1 : 1,
    );
  }
  const pointOf = (place: number): Point | undefined => {
    const box = boxes.get(ends[place].element);
    return box === undefined
      ? undefined
      : pointOnSide(box, ends[place].side, spreads[place]);
  };
  const groupOf = new Map<number, string>();
  for (const [key, members] of groups) {
    for (const place of members) {
      groupOf.set(place, key);
    }
  }
  const farEndOf = (place: number): number | undefined => {
    const { index, end } = ends[place];
    const edge = edges[index];
    const beside = end === 'source' ? edge.waypoints[0] : edge.waypoints.at(-1);
    return beside === undefined
      ? at.get(`${edge.id} ${end === 'source' ? 'target' : 'source'}`)
      : undefined;
  };
  const farOf = (place: number): Point | undefined => {
    const { index, end } = ends[place];
    const edge = edges[index];
    const beside = end === 'source' ? edge.waypoints[0] : edge.waypoints.at(-1);
    if (beside !== undefined) {
      return beside;
    }
    const far = farEndOf(place);
    return far === undefined
      ? end === 'source'
        ? edge.target
        : edge.source
      : pointOf(far);
  };
  const dirty = new Set(keys);
  for (let round = 0; round < largestRound && dirty.size > 0; round += 1) {
    for (const key of keys) {
      if (!dirty.delete(key)) {
        continue;
      }
      const members = (groups.get(key) ?? []).filter((place) => {
        const far = farEndOf(place);
        return far === undefined || groupOf.get(far) !== key;
      });
      if (members.length < 2) {
        continue;
      }
      const box = boxes.get(ends[members[0]].element);
      if (box === undefined) {
        continue;
      }
      const side = ends[members[0]].side;
      const slots = members.map((place) => spreads[place]);
      const points = slots.map((slot) => pointOnSide(box, side, slot));
      const fars = members.map(farOf);
      const cost = fars.map((far) =>
        points.map((point) =>
          far === undefined
            ? Number.NaN
            : Math.hypot(point.x - far.x, point.y - far.y),
        ),
      );
      if (cost.some((row) => row.some((value) => !Number.isFinite(value)))) {
        continue;
      }
      const order = cheapestAssignment(cost);
      const before = cost.reduce((total, row, place) => total + row[place], 0);
      const after = cost.reduce(
        (total, row, place) => total + row[order[place]],
        0,
      );
      if (after < before - 1e-6) {
        members.forEach((place, rank) => {
          spreads[place] = slots[order[rank]];
          const far = farEndOf(place);
          const farKey = far === undefined ? undefined : groupOf.get(far);
          if (farKey !== undefined) {
            dirty.add(farKey);
          }
        });
      }
    }
  }
  return spreads;
}

function cheapestAssignment(cost: readonly (readonly number[])[]): number[] {
  const size = cost.length;
  const rowPotential = Array.from({ length: size + 1 }, () => 0);
  const columnPotential = Array.from({ length: size + 1 }, () => 0);
  const rowAt = Array.from({ length: size + 1 }, () => 0);
  const way = Array.from({ length: size + 1 }, () => 0);
  for (let row = 1; row <= size; row += 1) {
    rowAt[0] = row;
    let column = 0;
    const least = Array.from(
      { length: size + 1 },
      () => Number.POSITIVE_INFINITY,
    );
    const used = Array.from({ length: size + 1 }, () => false);
    while (rowAt[column] !== 0) {
      used[column] = true;
      const current = rowAt[column];
      let delta = Number.POSITIVE_INFINITY;
      let next = 0;
      for (let other = 1; other <= size; other += 1) {
        if (!used[other]) {
          const reduced =
            cost[current - 1][other - 1] -
            rowPotential[current] -
            columnPotential[other];
          if (reduced < least[other]) {
            least[other] = reduced;
            way[other] = column;
          }
          if (least[other] < delta) {
            delta = least[other];
            next = other;
          }
        }
      }
      for (let other = 0; other <= size; other += 1) {
        if (used[other]) {
          rowPotential[rowAt[other]] += delta;
          columnPotential[other] -= delta;
        } else {
          least[other] -= delta;
        }
      }
      column = next;
    }
    while (column !== 0) {
      const previous = way[column];
      rowAt[column] = rowAt[previous];
      column = previous;
    }
  }
  const order = Array.from({ length: size }, () => 0);
  for (let column = 1; column <= size; column += 1) {
    order[rowAt[column] - 1] = column - 1;
  }
  return order;
}

type FlowEnd = (typeof flowEnds)[number];

function endOf(
  edge: CanvasEdgeGeometry,
  end: FlowEnd,
): {
  readonly element: ElementId | undefined;
  readonly side: HandleSide | undefined;
  readonly other: ElementId | undefined;
} {
  return end === 'source'
    ? {
        element: edge.sourceElement,
        side: edge.sourceSide,
        other: edge.targetElement,
      }
    : {
        element: edge.targetElement,
        side: edge.targetSide,
        other: edge.sourceElement,
      };
}

function headingOf(
  edge: CanvasEdgeGeometry,
  end: FlowEnd,
  boxes: ReadonlyMap<ElementId, NodeBox>,
): Point {
  const beside = end === 'source' ? edge.waypoints[0] : edge.waypoints.at(-1);
  if (beside !== undefined) {
    return beside;
  }
  const otherElement =
    end === 'source' ? edge.targetElement : edge.sourceElement;
  const otherSide = end === 'source' ? edge.targetSide : edge.sourceSide;
  const otherBox =
    otherElement === undefined ? undefined : boxes.get(otherElement);
  if (otherBox !== undefined) {
    return otherSide === undefined
      ? centreOf(otherBox)
      : pointOnSide(otherBox, otherSide, undefined);
  }
  return end === 'source' ? edge.target : edge.source;
}

function placed(
  edge: CanvasEdgeGeometry,
  end: FlowEnd,
  box: NodeBox,
  side: HandleSide,
  spread: SideSpread | undefined,
): CanvasEdgeGeometry {
  const point = pointOnSide(box, side, spread);
  const held = end === 'source' ? edge.sourceSpread : edge.targetSpread;
  const at = end === 'source' ? edge.source : edge.target;
  if (
    at.x === point.x &&
    at.y === point.y &&
    held?.fraction === spread?.fraction &&
    held?.ellipse === spread?.ellipse
  ) {
    return edge;
  }
  const { sourceSpread, targetSpread, ...rest } = edge;
  return end === 'source'
    ? {
        ...rest,
        ...(targetSpread === undefined ? {} : { targetSpread }),
        source: point,
        ...(spread === undefined ? {} : { sourceSpread: spread }),
      }
    : {
        ...rest,
        ...(sourceSpread === undefined ? {} : { sourceSpread }),
        target: point,
        ...(spread === undefined ? {} : { targetSpread: spread }),
      };
}
