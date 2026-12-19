import {
  geometryLimits,
  storedNumber,
  type Diagram,
  type ElementId,
  type FlowRoute,
  type Model,
  type Point,
  type Side,
} from '@saerskriven/model';
import { flowEndSpacing, pointOnSide, sideSlots } from './flow-spread.js';
import { centreOf, nodeBoxesOf, type NodeBox } from './handles.js';
import {
  laidOutFlows,
  processIds,
  type CanvasEdgeGeometry,
  type CanvasNode,
  type LaidOutFlows,
} from './layout.js';
import { pointerDecimals } from './resizing.js';

/**
 * Right-angled routes for the flows `flows` names that `diagram` draws, keyed
 * by flow id, for a caller to store with `setFlowRoutes` as given. Every
 * segment runs horizontally or vertically: bends sit at the decimals a pointer
 * stores, except that the first and last bend take the exact coordinate of the
 * end beside them on the axis they share, so that the segment to an end on a
 * process's curve, which rounding the bend would slant, stays straight. Each
 * end on an actor, process or store leaves its side at a right angle, from the
 * point the layout draws it at once the route is stored: the router pins the
 * side, places the ends that share a side in the order their routes leave,
 * and puts the first bend straight out from the end, which the layout's
 * spread then keeps. A free end, and an end drawn away from an element the
 * diagram does not place, are drawn at their own points, which the route
 * starts from as they are. A route keeps clear of the actors, processes,
 * stores and notes that are not its ends wherever the drawing leaves a way
 * around, prefers few bends, and avoids crossing the routes made before it,
 * shorter flows first. A box that overlaps the box of one of its ends is no
 * wall to it, though crossing it still costs, and one that holds a whole end,
 * such as a note behind the drawing, costs nothing to cross, except where it
 * overlaps a box that does not hold that end. Routes that share a corridor
 * are then moved apart, as far as the boxes beside the corridor allow; a
 * route the move would take into a box it kept clear of keeps its place.
 * Trust boundaries are no obstacle. Flows `flows` leaves out keep their
 * bends, and their ends count toward the spread of a side they share.
 *
 * The searches are bounded, so that past a few hundred flows a call gives
 * plainer routes rather than longer searches: one call takes up at most the
 * search states {@link routingBudget} allows, across all its passes, a number
 * that grows with the flows routed up to a ceiling. The states a call needs
 * grow with the number of flows and the size of the drawing. Measured on boxes
 * that do not overlap and cover about an eighth of the drawing, 300 flows among
 * 300 boxes on a drawing 6,000 by 3,600 or 8,000 by 4,800 took 4 to 15 million
 * states, and 400 among 400 on 8,000 by 4,800 up to 16 million, all within the
 * budget and with no flow through a box. Past the budget, as with 400 flows
 * among 400 boxes packed on a grid 4,800 by 3,600, or 500 among 500 on 9,000 by
 * 5,400, some searches run out and some routes go through boxes. A quarter of
 * the states may go to picking the sides, three quarters of what is then left
 * to routing the flows, and three quarters of what remains to each round that
 * routes them again where the drawn ends moved; one search takes at most four
 * times an even split of its share among the flows still to search. A search
 * that runs out keeps the cheapest route it found, or, with none, the route of
 * one or two bends between the ends that crosses the fewest boxes. A flow whose
 * sides no search picked leaves from the side that faces its other end, or,
 * where a box stands against that side, from the next side that is clear, and
 * its route is first looked for near the box its two ends span. A grid the
 * searches run on holds at most {@link gridPoints} points, past which nearby
 * lines are merged, so a route may keep less clear of a box or bend more,
 * though it stays at right angles. The rest of the work, such as laying out the
 * drawing, building the grid and moving routes apart, is outside the budget and
 * grows with the number of boxes and flows, so neither the time nor the memory
 * of a call is bounded. The same diagram gives the same routes on every run and
 * machine, whatever bends the routed flows held before. Every bend stays
 * within the model's geometry limits, so a route around a box that reaches
 * past them runs along the limit. A flow is left out, keeping its bends, only
 * where its route cannot be stored at right angles within those limits, as
 * where one of its ends lies past a limit and its route must leave it along
 * that limit.
 */
export function routeFlows(
  diagram: Diagram,
  model: Model,
  flows: ReadonlySet<ElementId>,
): Map<ElementId, FlowRoute> {
  return routingWork(diagram, model, flows).routes;
}

/**
 * The search states one call of {@link routeFlows} may take up: `states`, and
 * `perFlow` for each flow it routes, but never more than `ceiling`.
 */
export type RoutingBudget = {
  readonly states: number;
  readonly perFlow: number;
  readonly ceiling: number;
};

/**
 * The budget {@link routeFlows} works within: enough, with room to spare, for
 * 300 flows among 300 boxes that do not overlap, on a drawing 8,000 by 4,800,
 * to route with no flow through a box, while the ceiling still bounds the
 * searches of a larger drawing.
 */
export const routingBudget: RoutingBudget = {
  states: 2_000_000,
  perFlow: 60_000,
  ceiling: 20_000_000,
};

/**
 * The most points a grid that {@link routeFlows} searches may hold. The grid
 * takes about 140 bytes a point, and about 270 where a box holds a whole end,
 * so one grid takes at most about 50 or 100 megabytes; what the rest of the
 * call holds grows with the drawing.
 */
export const gridPoints = 360_000;

/**
 * The routes {@link routeFlows} gives, with the work it did: `states`, the
 * number of search states its searches took up, which grows with the
 * drawing's size and crowding up to the budget but not with the speed of the
 * machine, and `points`, the most points a grid it searched held. `budget`
 * bounds the states, {@link routingBudget} unless given.
 */
export function routingWork(
  diagram: Diagram,
  model: Model,
  flows: ReadonlySet<ElementId>,
  budget: RoutingBudget = routingBudget,
): {
  readonly routes: Map<ElementId, FlowRoute>;
  readonly states: number;
  readonly points: number;
} {
  const layout = laidOutFlows(diagram, model);
  const scene = sceneOf(layout, flows);
  const work: Work = {
    states: 0,
    share: 0,
    left: 1,
    points: 0,
    total: Math.min(
      budget.ceiling,
      budget.states + budget.perFlow * scene.jobs.length,
    ),
  };
  const choice = chosenSides(scene, portioned(work, sidesShare));
  let overrides = new Map<string, Point>();
  let routed = routedScene(scene, choice, overrides, portioned(work, 3 / 4));
  for (let round = 0; round < verifyRounds; round += 1) {
    const drawn = laidOutFlows(withRoutes(diagram, routed), model);
    const moved = movedEnds(drawn, scene, routed);
    if (moved.size === 0) {
      break;
    }
    overrides = new Map([...overrides, ...moved]);
    routed = routedScene(scene, choice, overrides, portioned(work, 3 / 4));
  }
  return {
    routes: new Map(
      scene.jobs.flatMap((job) => {
        const route = routed.get(job.id);
        return route === undefined
          ? []
          : [[job.id, storedRoute(route)] as const];
      }),
    ),
    states: work.states,
    points: work.points,
  };
}

type Work = {
  states: number;
  share: number;
  left: number;
  points: number;
  readonly total: number;
};

function portioned(work: Work, part: number): Work {
  work.share = work.states + Math.floor((work.total - work.states) * part);
  return work;
}

function storedRoute(routed: RoutedJob): FlowRoute {
  const { sourceSide, targetSide, waypoints } = routed;
  return {
    ...(sourceSide === undefined ? {} : { sourceSide }),
    ...(targetSide === undefined ? {} : { targetSide }),
    waypoints,
  };
}

const verifyRounds = 4;

const sidesShare = 1 / 4;

const searchSpread = 4;

const routeClearance = flowEndSpacing;

const guideReach = flowEndSpacing * 10;

const bendCost = 24;

const crossingCost = 48;

const sharingFactor = 0.5;

const clearanceWeight = 4;

const boxWeight = 60;

const fullSideCost = 400;

const nudgeMargin = flowEndSpacing / 2;

const nudgeRounds = 4;

type Rect = {
  readonly id: ElementId;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
};

type BoxEnd = {
  readonly kind: 'box';
  readonly element: ElementId;
  readonly box: NodeBox;
  readonly ellipse: boolean;
};

type PointEnd = { readonly kind: 'point'; readonly point: Point };

type RouteEnd = BoxEnd | PointEnd;

type Job = {
  readonly id: ElementId;
  readonly source: RouteEnd;
  readonly target: RouteEnd;
  readonly held: readonly RouteEnd[];
};

type HeldEnd = {
  readonly key: string;
  readonly toward: Point;
};

type Scene = {
  readonly rects: readonly Rect[];
  readonly jobs: readonly Job[];
  readonly held: ReadonlyMap<string, readonly HeldEnd[]>;
  readonly xSeeds: readonly Seed[];
  readonly ySeeds: readonly Seed[];
  readonly index: RectIndex;
};

type RectIndex<Kept extends Rect = Rect> = {
  readonly rects: readonly Kept[];
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly cellWidth: number;
  readonly cellHeight: number;
  readonly columns: number;
  readonly rows: number;
  readonly starts: Int32Array;
  readonly members: Int32Array;
  readonly seen: Uint32Array;
  visit: number;
};

const cellShare = 8;

function indexOf<Kept extends Rect>(rects: readonly Kept[]): RectIndex<Kept> {
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const rect of rects) {
    left = Math.min(left, rect.minX);
    top = Math.min(top, rect.minY);
    right = Math.max(right, rect.maxX);
    bottom = Math.max(bottom, rect.maxY);
  }
  if (rects.length === 0) {
    left = 0;
    top = 0;
    right = 0;
    bottom = 0;
  }
  const width = Math.max(right - left, 1);
  const height = Math.max(bottom - top, 1);
  const count = Math.max(rects.length, 1);
  let columns = Math.min(
    Math.max(Math.round(Math.sqrt((count * width) / height)), 1),
    count,
  );
  let rows = Math.min(Math.max(Math.round(count / columns), 1), count);
  for (;;) {
    let total = 0;
    let across = 0;
    let down = 0;
    for (const rect of rects) {
      const spanned =
        cellOf(rect.maxX, left, width / columns, columns) -
        cellOf(rect.minX, left, width / columns, columns) +
        1;
      const stacked =
        cellOf(rect.maxY, top, height / rows, rows) -
        cellOf(rect.minY, top, height / rows, rows) +
        1;
      total += spanned * stacked;
      across += spanned;
      down += stacked;
    }
    if (total <= cellShare * count || (columns === 1 && rows === 1)) {
      break;
    }
    if ((across >= down && columns > 1) || rows === 1) {
      columns = Math.ceil(columns / 2);
    } else {
      rows = Math.ceil(rows / 2);
    }
  }
  const cellWidth = width / columns;
  const cellHeight = height / rows;
  const starts = new Int32Array(columns * rows + 1);
  const ranges = rects.map((rect) => [
    cellOf(rect.minX, left, cellWidth, columns),
    cellOf(rect.maxX, left, cellWidth, columns),
    cellOf(rect.minY, top, cellHeight, rows),
    cellOf(rect.maxY, top, cellHeight, rows),
  ]);
  for (const [fromColumn, toColumn, fromRow, toRow] of ranges) {
    for (let row = fromRow; row <= toRow; row += 1) {
      for (let column = fromColumn; column <= toColumn; column += 1) {
        starts[row * columns + column + 1] += 1;
      }
    }
  }
  for (let cell = 0; cell < columns * rows; cell += 1) {
    starts[cell + 1] += starts[cell];
  }
  const cursor = starts.slice(0, -1);
  const members = new Int32Array(starts[columns * rows]);
  ranges.forEach(([fromColumn, toColumn, fromRow, toRow], member) => {
    for (let row = fromRow; row <= toRow; row += 1) {
      for (let column = fromColumn; column <= toColumn; column += 1) {
        members[cursor[row * columns + column]] = member;
        cursor[row * columns + column] += 1;
      }
    }
  });
  return {
    rects,
    left,
    top,
    right,
    bottom,
    cellWidth,
    cellHeight,
    columns,
    rows,
    starts,
    members,
    seen: new Uint32Array(rects.length),
    visit: 0,
  };
}

function cellOf(
  value: number,
  from: number,
  size: number,
  count: number,
): number {
  return Math.min(Math.max(Math.floor((value - from) / size), 0), count - 1);
}

function nearby<Kept extends Rect>(
  index: RectIndex<Kept>,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): Kept[] {
  const found: Kept[] = [];
  if (outside(index, minX, minY, maxX, maxY)) {
    return found;
  }
  index.visit += 1;
  const { columns, rows, cellWidth, cellHeight, left, top } = index;
  const toColumn = cellOf(maxX, left, cellWidth, columns);
  const toRow = cellOf(maxY, top, cellHeight, rows);
  for (let row = cellOf(minY, top, cellHeight, rows); row <= toRow; row += 1) {
    for (
      let column = cellOf(minX, left, cellWidth, columns);
      column <= toColumn;
      column += 1
    ) {
      collected(index, row * columns + column, minX, minY, maxX, maxY, found);
    }
  }
  return found;
}

function outside(
  index: RectIndex,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): boolean {
  return (
    maxX < index.left ||
    maxY < index.top ||
    minX > index.right ||
    minY > index.bottom
  );
}

function collected<Kept extends Rect>(
  index: RectIndex<Kept>,
  cell: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  found: Kept[],
): void {
  for (let at = index.starts[cell]; at < index.starts[cell + 1]; at += 1) {
    const member = index.members[at];
    if (index.seen[member] === index.visit) {
      continue;
    }
    index.seen[member] = index.visit;
    const rect = index.rects[member];
    if (
      rect.minX <= maxX &&
      minX <= rect.maxX &&
      rect.minY <= maxY &&
      minY <= rect.maxY
    ) {
      found.push(rect);
    }
  }
}

function nearestFirst<Kept extends Rect>(
  index: RectIndex<Kept>,
  across: boolean,
  from: number,
  to: number,
  low: number,
  high: number,
  take: (band: Kept[]) => boolean,
): void {
  const [minX, minY, maxX, maxY] = across
    ? [from, low, to, high]
    : [low, from, high, to];
  if (outside(index, minX, minY, maxX, maxY)) {
    return;
  }
  index.visit += 1;
  const { columns, rows, cellWidth, cellHeight, left, top } = index;
  const [bandFrom, bandTo] = across
    ? [
        cellOf(from, left, cellWidth, columns),
        cellOf(to, left, cellWidth, columns),
      ]
    : [cellOf(from, top, cellHeight, rows), cellOf(to, top, cellHeight, rows)];
  const [crossFrom, crossTo] = across
    ? [cellOf(low, top, cellHeight, rows), cellOf(high, top, cellHeight, rows)]
    : [
        cellOf(low, left, cellWidth, columns),
        cellOf(high, left, cellWidth, columns),
      ];
  for (let band = bandFrom; band <= bandTo; band += 1) {
    const found: Kept[] = [];
    for (let cross = crossFrom; cross <= crossTo; cross += 1) {
      collected(
        index,
        across ? cross * columns + band : band * columns + cross,
        minX,
        minY,
        maxX,
        maxY,
        found,
      );
    }
    if (found.length > 0 && take(found)) {
      return;
    }
  }
}

type FlowEnd = 'source' | 'target';

const flowEnds: readonly FlowEnd[] = ['source', 'target'];

const boxedKinds: ReadonlySet<CanvasNode['kind']> = new Set([
  'actor',
  'process',
  'store',
  'text',
]);

function sceneOf(layout: LaidOutFlows, flows: ReadonlySet<ElementId>): Scene {
  const boxed = layout.nodes.filter((node) => boxedKinds.has(node.kind));
  const boxes = nodeBoxesOf(boxed);
  const ellipses = processIds(layout.nodes);
  const rects = boxed.map((node) => ({
    id: node.id,
    minX: node.position.x,
    minY: node.position.y,
    maxX: node.position.x + node.size.width,
    maxY: node.position.y + node.size.height,
  }));
  const endOf = (edge: CanvasEdgeGeometry, end: FlowEnd): RouteEnd => {
    const element = end === 'source' ? edge.sourceElement : edge.targetElement;
    const box = element === undefined ? undefined : boxes.get(element);
    return element === undefined || box === undefined
      ? { kind: 'point', point: end === 'source' ? edge.source : edge.target }
      : { kind: 'box', element, box, ellipse: ellipses.has(element) };
  };
  const index = indexOf(rects);
  const jobs = layout.edges
    .filter((edge) => flows.has(edge.id))
    .map((edge) => {
      const source = endOf(edge, 'source');
      const target = endOf(edge, 'target');
      return {
        id: edge.id,
        source,
        target,
        held: [source, target].filter((end) => {
          const { minX, minY, maxX, maxY } = extentOf(end);
          return nearby(index, minX, minY, maxX, maxY).some((rect) =>
            holding(rect, end),
          );
        }),
      };
    });
  jobs.sort(
    (one, other) => reach(one) - reach(other) || byText(one.id, other.id),
  );
  const held = new Map<string, HeldEnd[]>();
  for (const edge of layout.edges) {
    if (flows.has(edge.id)) {
      continue;
    }
    for (const end of flowEnds) {
      const element =
        end === 'source' ? edge.sourceElement : edge.targetElement;
      const side = end === 'source' ? edge.sourceSide : edge.targetSide;
      if (element !== undefined && side !== undefined) {
        const key = sideKey(element, side);
        const ends = held.get(key) ?? [];
        ends.push({
          key: `${edge.id} ${end}`,
          toward: headingOf(edge, end, boxes),
        });
        held.set(key, ends);
      }
    }
  }
  const clearances = rects.map((rect) => grown(rect, routeClearance));
  return {
    rects,
    jobs,
    held,
    index,
    xSeeds: [
      ...clearances.flatMap((rect) => [
        { at: rect.minX, from: rect.minY, to: rect.maxY },
        { at: rect.maxX, from: rect.minY, to: rect.maxY },
      ]),
      ...channelsFromLowerBoxes(rects, true),
    ],
    ySeeds: [
      ...clearances.flatMap((rect) => [
        { at: rect.minY, from: rect.minX, to: rect.maxX },
        { at: rect.maxY, from: rect.minX, to: rect.maxX },
      ]),
      ...channelsFromLowerBoxes(rects, false),
    ],
  };
}

function holding(rect: Rect, end: RouteEnd): boolean {
  if (end.kind === 'point') {
    const { x, y } = end.point;
    return rect.minX < x && x < rect.maxX && rect.minY < y && y < rect.maxY;
  }
  const { position, size } = end.box;
  return (
    rect.id !== end.element &&
    rect.minX <= position.x &&
    position.x + size.width <= rect.maxX &&
    rect.minY <= position.y &&
    position.y + size.height <= rect.maxY
  );
}

function extentOf(end: RouteEnd): Omit<Rect, 'id'> {
  if (end.kind === 'point') {
    const { x, y } = end.point;
    return { minX: x, minY: y, maxX: x, maxY: y };
  }
  const { position, size } = end.box;
  return {
    minX: position.x,
    minY: position.y,
    maxX: position.x + size.width,
    maxY: position.y + size.height,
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
  const other = end === 'source' ? edge.targetElement : edge.sourceElement;
  const box = other === undefined ? undefined : boxes.get(other);
  if (box !== undefined) {
    return centreOf(box);
  }
  return end === 'source' ? edge.target : edge.source;
}

function reach(job: Job): number {
  const from = referenceOf(job.source);
  const to = referenceOf(job.target);
  return Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
}

function referenceOf(end: RouteEnd): Point {
  return end.kind === 'point' ? end.point : centreOf(end.box);
}

function byText(one: string, other: string): number {
  if (one === other) {
    return 0;
  }
  return one < other ? -1 : 1;
}

function sideKey(element: ElementId, side: Side): string {
  return `${element} ${side}`;
}

function withRoutes(
  diagram: Diagram,
  routes: ReadonlyMap<ElementId, FlowRoute>,
): Diagram {
  return {
    ...diagram,
    placements: diagram.placements.map((placement) => {
      const route = routes.get(placement.element);
      if (route === undefined || !('waypoints' in placement)) {
        return placement;
      }
      return {
        ...placement,
        source:
          route.sourceSide === undefined || 'position' in placement.source
            ? placement.source
            : { side: route.sourceSide },
        target:
          route.targetSide === undefined || 'position' in placement.target
            ? placement.target
            : { side: route.targetSide },
        waypoints: [...route.waypoints],
      };
    }),
  };
}

function movedEnds(
  drawn: LaidOutFlows,
  scene: Scene,
  routed: ReadonlyMap<ElementId, RoutedJob>,
): Map<string, Point> {
  const edges = new Map(drawn.edges.map((edge) => [edge.id, edge]));
  const moved = new Map<string, Point>();
  for (const job of scene.jobs) {
    const edge = edges.get(job.id);
    const route = routed.get(job.id);
    if (edge === undefined || route === undefined) {
      continue;
    }
    for (const end of flowEnds) {
      const expected = end === 'source' ? route.from : route.to;
      const at = end === 'source' ? edge.source : edge.target;
      if (expected.x !== at.x || expected.y !== at.y) {
        moved.set(`${job.id} ${end}`, at);
      }
    }
  }
  return moved;
}

const pointTolerance = 1e-6;

type RoutedJob = FlowRoute & { readonly from: Point; readonly to: Point };

type Anchor = {
  readonly point: Point;
  readonly port: Point;
  readonly side: Side | undefined;
};

function routedScene(
  scene: Scene,
  choice: Choice,
  overrides: ReadonlyMap<string, Point>,
  work: Work,
): Map<ElementId, RoutedJob> {
  const anchors = anchorsOf(scene, choice.sides, overrides);
  const grid = gridOf(scene, [...anchors.values()], work);
  const routes = scene.jobs.flatMap((job, index) => {
    const from = anchors.get(`${job.id} source`);
    const to = anchors.get(`${job.id} target`);
    if (from === undefined || to === undefined) {
      return [];
    }
    work.left = scene.jobs.length - index;
    const path =
      routedPath(grid, from, to, choice.guides.get(job.id), job.held) ??
      plainPath(from, to, scene.index);
    return [{ job, from, to, raw: [from.point, ...path, to.point] }];
  });
  const lines = nudged(
    routes.map(({ raw }) => raw),
    scene.index,
  );
  return new Map(
    routes.flatMap(({ job, from, to, raw }, index) => {
      const waypoints =
        storedBends(lines[index], from.point, to.point) ??
        storedBends(raw, from.point, to.point);
      if (waypoints === undefined) {
        return [];
      }
      return [
        [
          job.id,
          {
            ...(from.side === undefined ? {} : { sourceSide: from.side }),
            ...(to.side === undefined ? {} : { targetSide: to.side }),
            waypoints,
            from: from.point,
            to: to.point,
          },
        ] as const,
      ];
    }),
  );
}

function storedBends(
  points: readonly Point[],
  from: Point,
  to: Point,
): Point[] | undefined {
  const bends = squared(points).slice(1, -1).map(storedPointer).map(limited);
  const kept = endsKept(squared([from, ...bends, to]).slice(1, -1), from, to);
  return rightAngled([from, ...kept, to]) ? kept : undefined;
}

function limited(point: Point): Point {
  return { x: withinLimits(point.x), y: withinLimits(point.y) };
}

function withinLimits(value: number): number {
  return Math.min(Math.max(value, -geometryLimits.bound), geometryLimits.bound);
}

function rightAngled(points: readonly Point[]): boolean {
  return points
    .slice(1)
    .every(
      (point, index) =>
        point.x === points[index].x || point.y === points[index].y,
    );
}

function squared(points: readonly Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    let last = kept.at(-1);
    let before = kept.at(-2);
    while (
      last !== undefined &&
      before !== undefined &&
      !samePoint(last, point) &&
      ((sameValue(before.x, last.x) && sameValue(last.x, point.x)) ||
        (sameValue(before.y, last.y) && sameValue(last.y, point.y)))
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

function samePoint(one: Point, other: Point): boolean {
  return sameValue(one.x, other.x) && sameValue(one.y, other.y);
}

function storedPointer(point: Point): Point {
  return {
    x: storedNumber(point.x, pointerDecimals),
    y: storedNumber(point.y, pointerDecimals),
  };
}

function endsKept(bends: Point[], from: Point, to: Point): Point[] {
  const last = bends.length - 1;
  if (last >= 0) {
    bends[0] = keptBeside(bends[0], from);
    bends[last] = keptBeside(bends[last], to);
  }
  return bends;
}

function keptBeside(bend: Point, end: Point): Point {
  return {
    x: Math.abs(bend.x - end.x) < roundingReach ? end.x : bend.x,
    y: Math.abs(bend.y - end.y) < roundingReach ? end.y : bend.y,
  };
}

const roundingReach = 10 ** -pointerDecimals;

function sameValue(one: number, other: number): boolean {
  return Math.abs(one - other) <= pointTolerance;
}

const outward: Record<Side, number> = { right: 0, bottom: 1, left: 2, top: 3 };

const stepX = Int8Array.of(1, 0, -1, 0);

const stepY = Int8Array.of(0, 1, 0, -1);

type Choice = {
  readonly sides: ReadonlyMap<string, Side>;
  readonly guides: ReadonlyMap<ElementId, readonly Point[]>;
};

function chosenSides(scene: Scene, work: Work): Choice {
  const counts = new Map<string, number>(
    [...scene.held].map(([key, ends]) => [key, ends.length]),
  );
  const middles = scene.jobs.flatMap((job) =>
    flowEnds.flatMap((end): Anchor[] => {
      const routeEnd = job[end];
      return routeEnd.kind === 'box'
        ? sidesOf.map((side) => middleAnchor(routeEnd, side, scene.index))
        : [{ point: routeEnd.point, port: routeEnd.point, side: undefined }];
    }),
  );
  const grid = gridOf(scene, middles, work);
  const chosen = new Map<string, Side>();
  const guides = new Map<ElementId, readonly Point[]>();
  for (const [index, job] of scene.jobs.entries()) {
    work.left = scene.jobs.length - index;
    const starts = candidatesOf(job.source, scene.index, counts);
    const goals = candidatesOf(job.target, scene.index, counts);
    const found = cheapestPath(grid, starts, goals, undefined, job.held);
    if (found !== undefined) {
      commit(grid, found.nodes);
      guides.set(
        job.id,
        squared(found.nodes.map((node) => pointOf(grid, node))),
      );
    } else if (grid.scratch.over) {
      guides.set(job.id, []);
    }
    for (const [end, picked] of [
      [
        'source',
        found?.start.side ?? openFacing(job.source, job.target, scene.index),
      ],
      [
        'target',
        found?.goal.side ?? openFacing(job.target, job.source, scene.index),
      ],
    ] as const) {
      const routeEnd = job[end];
      const side = picked;
      if (routeEnd.kind === 'box' && side !== undefined) {
        chosen.set(`${job.id} ${end}`, side);
        const key = sideKey(routeEnd.element, side);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  return { sides: chosen, guides };
}

const sidesOf: readonly Side[] = ['top', 'right', 'bottom', 'left'];

function openFacing(
  end: RouteEnd,
  other: RouteEnd,
  rects: RectIndex,
): Side | undefined {
  if (end.kind === 'point') {
    return undefined;
  }
  const from = centreOf(end.box);
  const to = referenceOf(other);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const across: Side = dx < 0 ? 'left' : 'right';
  const down: Side = dy < 0 ? 'top' : 'bottom';
  const [first, second]: readonly Side[] =
    Math.abs(dx) >= Math.abs(dy) ? [across, down] : [down, across];
  const order = [first, second, opposite[second], opposite[first]];
  return order.find((side) => !walledOff(end, side, rects)) ?? first;
}

const opposite: Record<Side, Side> = {
  top: 'bottom',
  right: 'left',
  bottom: 'top',
  left: 'right',
};

function walledOff(end: BoxEnd, side: Side, rects: RectIndex): boolean {
  const middle = pointOnSide(end.box, side, undefined);
  const x = middle.x + stepX[outward[side]] * routeClearance;
  const y = middle.y + stepY[outward[side]] * routeClearance;
  const own = extentOf(end);
  return nearby(rects, x, y, x, y).some(
    (rect) =>
      rect.id !== end.element &&
      !(
        rect.minX < own.maxX &&
        own.minX < rect.maxX &&
        rect.minY < own.maxY &&
        own.minY < rect.maxY
      ) &&
      rect.minX < x &&
      x < rect.maxX &&
      rect.minY < y &&
      y < rect.maxY,
  );
}

type Candidate = {
  readonly port: Point;
  readonly direction: number | undefined;
  readonly cost: number;
  readonly side: Side | undefined;
};

function candidatesOf(
  end: RouteEnd,
  rects: RectIndex,
  counts: ReadonlyMap<string, number>,
): Candidate[] {
  if (end.kind === 'point') {
    return [
      { port: end.point, direction: undefined, cost: 0, side: undefined },
    ];
  }
  return sidesOf.map((side) => {
    const held = counts.get(sideKey(end.element, side)) ?? 0;
    const room = sideSlots(end.box, side, held + 1, end.ellipse);
    return {
      port: middleAnchor(end, side, rects).port,
      direction: outward[side],
      cost: held > 0 && room === undefined ? fullSideCost : 0,
      side,
    };
  });
}

function middleAnchor(end: BoxEnd, side: Side, rects: RectIndex): Anchor {
  const point = pointOnSide(end.box, side, undefined);
  return { point, port: portOf(end, side, point, rects), side };
}

function portOf(
  end: BoxEnd,
  side: Side,
  point: Point,
  index: RectIndex,
): Point {
  const { position, size } = end.box;
  const dx = stepX[outward[side]];
  const dy = stepY[outward[side]];
  const edge =
    side === 'top'
      ? position.y
      : side === 'bottom'
        ? position.y + size.height
        : side === 'left'
          ? position.x
          : position.x + size.width;
  const level = side === 'top' || side === 'bottom';
  const across = level ? point.x : point.y;
  let stub = routeClearance;
  const outer = edge + (dx + dy) * routeClearance * 2;
  const near = level
    ? nearby(
        index,
        across,
        Math.min(edge, outer),
        across,
        Math.max(edge, outer),
      )
    : nearby(
        index,
        Math.min(edge, outer),
        across,
        Math.max(edge, outer),
        across,
      );
  for (const rect of near) {
    if (
      rect.id === end.element ||
      !(level
        ? rect.minX < across && across < rect.maxX
        : rect.minY < across && across < rect.maxY)
    ) {
      continue;
    }
    const gap =
      side === 'top'
        ? edge - rect.maxY
        : side === 'bottom'
          ? rect.minY - edge
          : side === 'left'
            ? edge - rect.maxX
            : rect.minX - edge;
    if (gap > 0) {
      stub = Math.min(stub, gap / 2);
    }
  }
  return limited(
    dx === 0
      ? { x: point.x, y: edge + dy * stub }
      : { x: edge + dx * stub, y: point.y },
  );
}

function anchorsOf(
  scene: Scene,
  sides: ReadonlyMap<string, Side>,
  overrides: ReadonlyMap<string, Point>,
): Map<string, Anchor> {
  const anchors = new Map<string, Anchor>();
  const groups = new Map<
    string,
    { end: BoxEnd; side: Side; members: { key: string; order: number[] }[] }
  >();
  for (const job of scene.jobs) {
    for (const end of flowEnds) {
      const routeEnd = job[end];
      const key = `${job.id} ${end}`;
      if (routeEnd.kind === 'point') {
        anchors.set(key, {
          point: routeEnd.point,
          port: routeEnd.point,
          side: undefined,
        });
        continue;
      }
      const side = sides.get(key);
      if (side === undefined) {
        continue;
      }
      const other = end === 'source' ? job.target : job.source;
      const group = sideKey(routeEnd.element, side);
      const held = groups.get(group) ?? { end: routeEnd, side, members: [] };
      held.members.push({
        key,
        order: orderOf(routeEnd, side, referenceOf(other)),
      });
      groups.set(group, held);
    }
  }
  for (const [group, { end, side, members }] of groups) {
    const ordered = [
      ...members,
      ...(scene.held.get(group) ?? []).map((held) => ({
        key: held.key,
        order: orderOf(end, side, held.toward),
      })),
    ];
    ordered.sort(
      (one, other) =>
        compareOrders(one.order, other.order) || byText(one.key, other.key),
    );
    const slots = sideSlots(end.box, side, ordered.length, end.ellipse);
    const routing = new Set(members.map((member) => member.key));
    ordered.forEach(({ key }, rank) => {
      if (!routing.has(key)) {
        return;
      }
      const point =
        overrides.get(key) ?? pointOnSide(end.box, side, slots?.[rank]);
      anchors.set(key, {
        point,
        port: portOf(end, side, point, scene.index),
        side,
      });
    });
  }
  return anchors;
}

function orderOf(end: BoxEnd, side: Side, toward: Point): number[] {
  const middle = pointOnSide(end.box, side, undefined);
  const along = side === 'top' || side === 'bottom' ? 'x' : 'y';
  const away = side === 'top' || side === 'bottom' ? 'y' : 'x';
  const out =
    side === 'top' || side === 'left'
      ? middle[away] - toward[away]
      : toward[away] - middle[away];
  const offset = toward[along] - middle[along];
  if (Math.abs(offset) <= pointTolerance) {
    return [1, 0];
  }
  return offset < 0 ? [0, Math.max(out, 0)] : [2, -Math.max(out, 0)];
}

function compareOrders(
  one: readonly number[],
  other: readonly number[],
): number {
  for (let index = 0; index < one.length; index += 1) {
    const difference = one[index] - other[index];
    if (Math.abs(difference) > pointTolerance) {
      return difference;
    }
  }
  return 0;
}

type Grid = {
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  readonly across: Float64Array;
  readonly down: Float64Array;
  readonly acrossLength: Float64Array;
  readonly downLength: Float64Array;
  readonly acrossBoxes: Uint32Array;
  readonly downBoxes: Uint32Array;
  readonly acrossClear: Uint32Array;
  readonly downClear: Uint32Array;
  readonly boxHull: Hull | undefined;
  readonly clearHull: Hull | undefined;
  readonly acrossOpen: Uint8Array;
  readonly downOpen: Uint8Array;
  readonly junction: Uint8Array;
  readonly acrossUse: Int32Array;
  readonly downUse: Int32Array;
  readonly nodeAcross: Int32Array;
  readonly nodeDown: Int32Array;
  readonly scratch: Scratch;
};

type Scratch = {
  readonly cost: Float64Array;
  readonly parent: Int32Array;
  readonly origin: Int32Array;
  readonly stamp: Uint32Array;
  readonly goal: Uint32Array;
  readonly allowed: Uint32Array;
  readonly heap: Heap;
  search: number;
  over: boolean;
  readonly work: Work;
};

type Seed = { readonly at: number; readonly from: number; readonly to: number };

function gridOf(scene: Scene, anchors: readonly Anchor[], work: Work): Grid {
  const { rects } = scene;
  const xSeeds = [
    ...scene.xSeeds,
    ...anchors.map(({ port }) => ({ at: port.x, from: port.y, to: port.y })),
  ].map(seedWithinLimits);
  const ySeeds = [
    ...scene.ySeeds,
    ...anchors.map(({ port }) => ({ at: port.y, from: port.x, to: port.x })),
  ].map(seedWithinLimits);
  const { xs, ys } = linesOf(
    xSeeds,
    ySeeds,
    anchors.map(({ port }) => port),
  );
  const width = xs.length;
  const height = ys.length;
  work.points = Math.max(work.points, width * height);
  const acrossCount = Math.max(width - 1, 0) * height;
  const downCount = width * Math.max(height - 1, 0);
  const anyHeld = scene.jobs.some((job) => job.held.length > 0);
  const grid: Grid = {
    xs,
    ys,
    across: new Float64Array(acrossCount).fill(1),
    down: new Float64Array(downCount).fill(1),
    acrossLength: xs.slice(1).map((x, index) => x - xs[index]),
    downLength: ys.slice(1).map((y, index) => y - ys[index]),
    acrossBoxes: new Uint32Array(acrossCount),
    downBoxes: new Uint32Array(downCount),
    acrossClear: new Uint32Array(acrossCount),
    downClear: new Uint32Array(downCount),
    boxHull: anyHeld ? hullOf(acrossCount, downCount) : undefined,
    clearHull: anyHeld ? hullOf(acrossCount, downCount) : undefined,
    acrossOpen: new Uint8Array(acrossCount),
    downOpen: new Uint8Array(downCount),
    junction: new Uint8Array(width * height),
    acrossUse: new Int32Array(acrossCount),
    downUse: new Int32Array(downCount),
    nodeAcross: new Int32Array(width * height),
    nodeDown: new Int32Array(width * height),
    scratch: {
      cost: new Float64Array(width * height * 4),
      parent: new Int32Array(width * height * 4),
      origin: new Int32Array(width * height * 4),
      stamp: new Uint32Array(width * height * 4),
      goal: new Uint32Array(width * height),
      allowed: new Uint32Array(width * height),
      heap: new Heap(),
      search: 0,
      over: false,
      work,
    },
  };
  opened(grid, xSeeds, rects, true);
  opened(grid, ySeeds, rects, false);
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const across =
        (column > 0 && grid.acrossOpen[row * (width - 1) + column - 1] > 0) ||
        (column + 1 < width && grid.acrossOpen[row * (width - 1) + column] > 0);
      const down =
        (row > 0 && grid.downOpen[column * (height - 1) + row - 1] > 0) ||
        (row + 1 < height && grid.downOpen[column * (height - 1) + row] > 0);
      grid.junction[row * width + column] = across && down ? 1 : 0;
    }
  }
  for (const anchor of anchors) {
    grid.junction[nodeAt(grid, anchor.port)] = 1;
  }
  coverage(grid, rects);
  grid.across.forEach((_, edge) => {
    grid.across[edge] = weightOf(
      grid.acrossBoxes[edge],
      grid.acrossClear[edge],
    );
  });
  grid.down.forEach((_, edge) => {
    grid.down[edge] = weightOf(grid.downBoxes[edge], grid.downClear[edge]);
  });
  return grid;
}

function seedWithinLimits(seed: Seed): Seed {
  const at = withinLimits(seed.at);
  const from = withinLimits(seed.from);
  const to = withinLimits(seed.to);
  return at === seed.at && from === seed.from && to === seed.to
    ? seed
    : { at, from, to };
}

type Hull = { readonly across: Float64Array; readonly down: Float64Array };

function hullOf(acrossCount: number, downCount: number): Hull {
  return { across: unbounded(acrossCount), down: unbounded(downCount) };
}

function unbounded(count: number): Float64Array {
  const bounds = new Float64Array(count * 4);
  for (let at = 0; at < bounds.length; at += 4) {
    bounds[at] = Number.NEGATIVE_INFINITY;
    bounds[at + 1] = Number.NEGATIVE_INFINITY;
    bounds[at + 2] = Number.POSITIVE_INFINITY;
    bounds[at + 3] = Number.POSITIVE_INFINITY;
  }
  return bounds;
}

function weightOf(boxes: number, clear: number): number {
  if (boxes > 0) {
    return boxWeight;
  }
  return clear > 0 ? clearanceWeight : 1;
}

function opened(
  grid: Grid,
  seeds: readonly Seed[],
  rects: readonly Rect[],
  vertical: boolean,
): void {
  const lines = vertical ? grid.xs : grid.ys;
  const byLine = new Map<number, Seed[]>();
  for (const seed of seeds) {
    const line = nearestOf(lines, seed.at);
    const onLine = byLine.get(line);
    if (onLine === undefined) {
      byLine.set(line, [seed]);
    } else {
      onLine.push(seed);
    }
  }
  const order = [...byLine.keys()];
  order.sort((one, other) => one - other);
  const sorted = [...rects];
  sorted.sort((one, other) =>
    vertical ? one.minX - other.minX : one.minY - other.minY,
  );
  const lowOf = (rect: Rect): number => (vertical ? rect.minY : rect.minX);
  const past = (rect: Rect, at: number): boolean =>
    (vertical ? rect.maxX : rect.maxY) > at;
  let added = 0;
  let active: Rect[] = [];
  for (const line of order) {
    const at = lines[line];
    const fresh: Rect[] = [];
    while (
      added < sorted.length &&
      (vertical ? sorted[added].minX : sorted[added].minY) < at
    ) {
      if (past(sorted[added], at)) {
        fresh.push(sorted[added]);
      }
      added += 1;
    }
    fresh.sort((one, other) => lowOf(one) - lowOf(other));
    active = mergedBy(
      active.filter((rect) => past(rect, at)),
      fresh,
      lowOf,
    );
    const blocked = blockedOf(active, vertical);
    const lineSeeds = byLine.get(line) ?? [];
    openStretches(
      grid,
      vertical,
      line,
      blocked,
      lineSeeds.filter((seed) => !heldOnLine(blocked, seed)),
    );
    const held = lineSeeds.filter((seed) => heldOnLine(blocked, seed));
    if (held.length > fewSeeds * Math.log2(blocked.lows.length + 2)) {
      openedAround(grid, vertical, line, blocked, held);
    } else {
      for (const seed of held) {
        walkedAround(grid, vertical, line, blocked, seed);
      }
    }
  }
}

type Blocked = {
  readonly lows: Float64Array;
  readonly highs: Float64Array;
  readonly reach: Float64Array;
};

function mergedBy(
  one: readonly Rect[],
  other: readonly Rect[],
  key: (rect: Rect) => number,
): Rect[] {
  if (other.length === 0) {
    return [...one];
  }
  const both: Rect[] = [];
  let left = 0;
  let right = 0;
  while (left < one.length || right < other.length) {
    if (
      right >= other.length ||
      (left < one.length && key(one[left]) <= key(other[right]))
    ) {
      both.push(one[left]);
      left += 1;
    } else {
      both.push(other[right]);
      right += 1;
    }
  }
  return both;
}

function blockedOf(active: readonly Rect[], vertical: boolean): Blocked {
  const count = active.length;
  const lows = new Float64Array(count);
  const highs = new Float64Array(count);
  const furthestAt = new Float64Array(count);
  let furthest = Number.NEGATIVE_INFINITY;
  for (let at = 0; at < count; at += 1) {
    const rect = active[at];
    lows[at] = vertical ? rect.minY : rect.minX;
    highs[at] = vertical ? rect.maxY : rect.maxX;
    furthest = Math.max(furthest, highs[at]);
    furthestAt[at] = furthest;
  }
  return { lows, highs, reach: furthestAt };
}

function heldOnLine(blocked: Blocked, seed: Seed): boolean {
  const before = firstFrom(blocked.lows, seed.from);
  return before > 0 && blocked.reach[before - 1] > seed.to;
}

function openStretches(
  grid: Grid,
  vertical: boolean,
  line: number,
  blocked: Blocked,
  seeds: readonly Seed[],
): void {
  if (seeds.length === 0) {
    return;
  }
  const along = vertical ? grid.ys : grid.xs;
  const sorted = [...seeds];
  sorted.sort((one, other) => one.from - other.from);
  const froms = Float64Array.from(sorted, ({ from }) => from);
  const furthest = new Float64Array(sorted.length);
  sorted.forEach(({ to }, index) => {
    furthest[index] = Math.max(
      to,
      index > 0 ? furthest[index - 1] : Number.NEGATIVE_INFINITY,
    );
  });
  const { lows, highs } = blocked;
  let start = Number.NEGATIVE_INFINITY;
  for (let stretch = 0; stretch <= lows.length; stretch += 1) {
    const low =
      stretch < lows.length ? lows[stretch] : Number.POSITIVE_INFINITY;
    const last = firstAbove(froms, low) - 1;
    if (low > start && last >= 0 && furthest[last] >= start) {
      openSpan(grid, vertical, line, along, start, low);
    }
    if (stretch < lows.length) {
      start = Math.max(start, highs[stretch]);
    }
  }
}

function openedAround(
  grid: Grid,
  vertical: boolean,
  line: number,
  blocked: Blocked,
  seeds: readonly Seed[],
): void {
  const along = vertical ? grid.ys : grid.xs;
  const { lows, highs } = blocked;
  const count = lows.length;
  const next = new Int32Array(count);
  const extent = new Float64Array(count);
  const stack: number[] = [];
  for (let stretch = count - 1; stretch >= 0; stretch -= 1) {
    let furthest = highs[stretch];
    while (stack.length > 0 && lows[stack[stack.length - 1]] <= furthest) {
      furthest = Math.max(furthest, extent[stack.pop() ?? 0]);
    }
    next[stretch] = stack.length > 0 ? stack[stack.length - 1] : count;
    extent[stretch] = furthest;
    stack.push(stretch);
  }
  const ranked = Float64Array.from(highs);
  ranked.sort();
  const present = new Int32Array(ranked.length + 1);
  const ordered = seeds.map((seed) => ({
    seed,
    before: firstFrom(lows, seed.from),
  }));
  ordered.sort((one, other) => one.before - other.before);
  const done = new Map<number, Set<number>>();
  const open = (from: number, to: number): void => {
    const ends = done.get(from) ?? new Set<number>();
    if (!ends.has(to)) {
      ends.add(to);
      done.set(from, ends);
      openSpan(grid, vertical, line, along, from, to);
    }
  };
  let counted = 0;
  for (const { seed, before } of ordered) {
    for (; counted < before; counted += 1) {
      for (
        let rank = firstFrom(ranked, highs[counted]) + 1;
        rank <= ranked.length;
        rank += rank & -rank
      ) {
        present[rank] += 1;
      }
    }
    let start = largestUpTo(ranked, present, seed.to);
    for (let stretch = before; ; stretch = next[stretch]) {
      if (stretch >= count) {
        if (seed.to >= start) {
          open(start, Number.POSITIVE_INFINITY);
        }
        break;
      }
      const low = lows[stretch];
      if (low > start && seed.to >= start) {
        open(start, low);
      }
      start = Math.max(start, extent[stretch]);
      if (low > seed.to || start > seed.to) {
        break;
      }
    }
  }
}

const fewSeeds = 4;

function walkedAround(
  grid: Grid,
  vertical: boolean,
  line: number,
  blocked: Blocked,
  seed: Seed,
): void {
  const along = vertical ? grid.ys : grid.xs;
  const { lows, highs } = blocked;
  let start = Number.NEGATIVE_INFINITY;
  for (let stretch = 0; stretch < lows.length; stretch += 1) {
    const low = lows[stretch];
    if (low < seed.from && highs[stretch] > seed.to) {
      continue;
    }
    if (low > start && seed.from <= low && seed.to >= start) {
      openSpan(grid, vertical, line, along, start, low);
    }
    if (low > seed.to) {
      return;
    }
    start = Math.max(start, highs[stretch]);
  }
  if (seed.to >= start) {
    openSpan(grid, vertical, line, along, start, Number.POSITIVE_INFINITY);
  }
}

function largestUpTo(
  ranked: Float64Array,
  present: Int32Array,
  value: number,
): number {
  let wanted = 0;
  for (let rank = firstAbove(ranked, value); rank > 0; rank -= rank & -rank) {
    wanted += present[rank];
  }
  if (wanted === 0) {
    return Number.NEGATIVE_INFINITY;
  }
  let rank = 0;
  for (let step = highestBit(ranked.length); step > 0; step >>= 1) {
    if (rank + step <= ranked.length && present[rank + step] < wanted) {
      rank += step;
      wanted -= present[rank];
    }
  }
  return ranked[rank];
}

function highestBit(value: number): number {
  let bit = 1;
  while (bit * 2 <= value) {
    bit *= 2;
  }
  return bit;
}

function openSpan(
  grid: Grid,
  vertical: boolean,
  line: number,
  along: Float64Array,
  from: number,
  to: number,
): void {
  const width = grid.xs.length;
  const height = grid.ys.length;
  for (
    let step = firstAbove(along, from - pointTolerance);
    step + 1 < along.length && along[step + 1] <= to + pointTolerance;
    step += 1
  ) {
    if (vertical) {
      grid.downOpen[line * (height - 1) + step] = 1;
    } else {
      grid.acrossOpen[line * (width - 1) + step] = 1;
    }
  }
}

function linesOf(
  xSeeds: readonly Seed[],
  ySeeds: readonly Seed[],
  ports: readonly Point[],
): { readonly xs: Float64Array; readonly ys: Float64Array } {
  const xs = distinct(xSeeds.map(({ at }) => at));
  const ys = distinct(ySeeds.map(({ at }) => at));
  if (xs.length * ys.length <= gridPoints) {
    return { xs, ys };
  }
  const scale = Math.sqrt(gridPoints / (xs.length * ys.length));
  const columns = Math.max(Math.floor(xs.length * scale), 2);
  return {
    xs: merged(xs, distinct(ports.map(({ x }) => x)), columns),
    ys: merged(
      ys,
      distinct(ports.map(({ y }) => y)),
      Math.max(Math.floor(gridPoints / columns), 2),
    ),
  };
}

function distinct(values: readonly number[]): Float64Array {
  const lines = Float64Array.from(new Set(values));
  lines.sort();
  return lines;
}

function merged(
  lines: Float64Array,
  required: Float64Array,
  most: number,
): Float64Array {
  if (lines.length <= most) {
    return lines;
  }
  const kept = required.length * 2 <= most ? required : new Float64Array(0);
  const room = most - kept.length;
  let narrow = 0;
  let wide = lines[lines.length - 1] - lines[0] + 1;
  for (let step = 0; step < mergeSteps; step += 1) {
    const middle = (narrow + wide) / 2;
    if (clustered1d(lines, kept, middle).length <= room) {
      wide = middle;
    } else {
      narrow = middle;
    }
  }
  return distinct([...clustered1d(lines, kept, wide), ...kept]);
}

const mergeSteps = 48;

function clustered1d(
  lines: Float64Array,
  kept: Float64Array,
  width: number,
): number[] {
  const picked: number[] = [];
  const members: number[] = [];
  const close = (): void => {
    if (members.length > 0) {
      picked.push(members[members.length >> 1]);
      members.length = 0;
    }
  };
  let keptAt = 0;
  for (const line of lines) {
    while (keptAt < kept.length && kept[keptAt] < line) {
      keptAt += 1;
    }
    if (keptAt < kept.length && kept[keptAt] === line) {
      continue;
    }
    if (members.length > 0 && line - members[0] >= width) {
      close();
    }
    members.push(line);
  }
  close();
  return picked;
}

type Facing = Rect & { readonly of: Rect };

const nearestChannels = 8;

function channelsFromLowerBoxes(
  rects: readonly Rect[],
  across: boolean,
): Seed[] {
  const nearEdges = indexOf<Facing>(
    rects.map((rect) =>
      across
        ? { ...rect, maxX: rect.minX, of: rect }
        : { ...rect, maxY: rect.minY, of: rect },
    ),
  );
  const found: Seed[] = [];
  const narrow = routeClearance * 2;
  for (const lower of rects) {
    const farEdge = across ? lower.maxX : lower.maxY;
    const low = across ? lower.minY : lower.minX;
    const top = across ? lower.maxY : lower.maxX;
    const covered: number[][] = [];
    let kept = 0;
    nearestFirst(
      nearEdges,
      across,
      farEdge,
      farEdge + narrow,
      low - narrow,
      top + narrow,
      (band) => {
        const nearest = band.flatMap(({ of: higher }) => {
          const nearEdge = across ? higher.minX : higher.minY;
          const gap = nearEdge - farEdge;
          const from =
            Math.max(low, across ? higher.minY : higher.minX) - routeClearance;
          const to =
            Math.min(top, across ? higher.maxY : higher.maxX) + routeClearance;
          return gap > 0 && gap < narrow && from < to
            ? [{ gap, at: (farEdge + nearEdge) / 2, from, to }]
            : [];
        });
        nearest.sort(
          (first, second) =>
            first.gap - second.gap ||
            first.from - second.from ||
            first.to - second.to,
        );
        for (const { at, from, to } of nearest) {
          if (kept >= nearestChannels && coveredWhole(covered, from, to)) {
            continue;
          }
          found.push({ at, from, to });
          kept += 1;
          cover(covered, from, to);
          if (
            kept >= nearestChannels &&
            coveredWhole(covered, low - routeClearance, top + routeClearance)
          ) {
            return true;
          }
        }
        return false;
      },
    );
  }
  return found;
}

function coveredWhole(
  covered: readonly (readonly number[])[],
  from: number,
  to: number,
): boolean {
  return covered.some(([low, high]) => low <= from && to <= high);
}

function cover(covered: number[][], from: number, to: number): void {
  let low = from;
  let high = to;
  const kept = covered.filter(([one, other]) => {
    if (other < low || one > high) {
      return true;
    }
    low = Math.min(low, one);
    high = Math.max(high, other);
    return false;
  });
  covered.length = 0;
  covered.push(...kept, [low, high]);
}

function grown(rect: Rect, by: number): Rect {
  return {
    id: rect.id,
    minX: rect.minX - by,
    minY: rect.minY - by,
    maxX: rect.maxX + by,
    maxY: rect.maxY + by,
  };
}

type Span = {
  readonly rowFrom: number;
  readonly rowTo: number;
  readonly columnFrom: number;
  readonly columnTo: number;
  readonly downColumnFrom: number;
  readonly downColumnTo: number;
  readonly downRowFrom: number;
  readonly downRowTo: number;
};

function spanOf(grid: Grid, rect: Rect): Span {
  const { xs, ys } = grid;
  return {
    rowFrom: firstAbove(ys, rect.minY),
    rowTo: firstFrom(ys, rect.maxY),
    columnFrom: Math.max(firstAbove(xs, rect.minX) - 1, 0),
    columnTo: Math.min(firstFrom(xs, rect.maxX), xs.length - 1),
    downColumnFrom: firstAbove(xs, rect.minX),
    downColumnTo: firstFrom(xs, rect.maxX),
    downRowFrom: Math.max(firstAbove(ys, rect.minY) - 1, 0),
    downRowTo: Math.min(firstFrom(ys, rect.maxY), ys.length - 1),
  };
}

type Stretch = {
  readonly laneFrom: number;
  readonly laneTo: number;
  readonly stepFrom: number;
  readonly stepTo: number;
};

function coverage(grid: Grid, rects: readonly Rect[]): void {
  const width = grid.xs.length;
  const height = grid.ys.length;
  for (const box of [true, false]) {
    const spans = rects.map((rect) =>
      spanOf(grid, box ? rect : grown(rect, routeClearance)),
    );
    const across = spans.map((span) => ({
      laneFrom: span.rowFrom,
      laneTo: span.rowTo,
      stepFrom: span.columnFrom,
      stepTo: span.columnTo,
    }));
    const down = spans.map((span) => ({
      laneFrom: span.downColumnFrom,
      laneTo: span.downColumnTo,
      stepFrom: span.downRowFrom,
      stepTo: span.downRowTo,
    }));
    summed(
      box ? grid.acrossBoxes : grid.acrossClear,
      across,
      height,
      width - 1,
    );
    summed(box ? grid.downBoxes : grid.downClear, down, width, height - 1);
    const hull = box ? grid.boxHull : grid.clearHull;
    if (hull !== undefined) {
      hulled(hull.across, across, rects, height, width - 1);
      hulled(hull.down, down, rects, width, height - 1);
    }
  }
}

function summed(
  counts: Uint32Array,
  stretches: readonly Stretch[],
  lanes: number,
  steps: number,
): void {
  if (lanes <= 0 || steps <= 0) {
    return;
  }
  const stride = steps + 1;
  const sums = new Int32Array((lanes + 1) * stride);
  for (const { laneFrom, laneTo, stepFrom, stepTo } of stretches) {
    if (laneFrom < laneTo && stepFrom < stepTo) {
      sums[laneFrom * stride + stepFrom] += 1;
      sums[laneFrom * stride + stepTo] -= 1;
      sums[laneTo * stride + stepFrom] -= 1;
      sums[laneTo * stride + stepTo] += 1;
    }
  }
  for (let lane = 0; lane < lanes; lane += 1) {
    let running = 0;
    for (let step = 0; step < steps; step += 1) {
      running += sums[lane * stride + step];
      const above = lane > 0 ? counts[(lane - 1) * steps + step] : 0;
      counts[lane * steps + step] = above + running;
    }
  }
}

const hullSides = [
  { at: 0, larger: true, of: (rect: Rect): number => rect.minX },
  { at: 1, larger: true, of: (rect: Rect): number => rect.minY },
  { at: 2, larger: false, of: (rect: Rect): number => rect.maxX },
  { at: 3, larger: false, of: (rect: Rect): number => rect.maxY },
] as const;

function hulled(
  bounds: Float64Array,
  stretches: readonly Stretch[],
  rects: readonly Rect[],
  lanes: number,
  steps: number,
): void {
  if (lanes <= 0 || steps <= 0) {
    return;
  }
  const stride = steps + 1;
  const next = new Int32Array(lanes * stride);
  for (const { at, larger, of } of hullSides) {
    for (let lane = 0; lane < lanes; lane += 1) {
      for (let step = 0; step <= steps; step += 1) {
        next[lane * stride + step] = step;
      }
    }
    const order = rects.map((_, index) => index);
    order.sort(
      (one, other) =>
        (larger
          ? of(rects[other]) - of(rects[one])
          : of(rects[one]) - of(rects[other])) || one - other,
    );
    for (const index of order) {
      const value = of(rects[index]);
      const { laneFrom, laneTo, stepFrom, stepTo } = stretches[index];
      for (let lane = laneFrom; lane < laneTo; lane += 1) {
        const base = lane * stride;
        let step = unpainted(next, base, stepFrom);
        while (step < stepTo) {
          bounds[(lane * steps + step) * 4 + at] = value;
          next[base + step] = step + 1;
          step = unpainted(next, base, step + 1);
        }
      }
    }
  }
}

function unpainted(next: Int32Array, base: number, step: number): number {
  let at = step;
  while (next[base + at] !== at) {
    const after = next[base + next[base + at]];
    next[base + at] = after;
    at = after;
  }
  return at;
}

function inSpan(
  span: Span,
  across: boolean,
  lane: number,
  step: number,
): boolean {
  return across
    ? lane >= span.rowFrom &&
        lane < span.rowTo &&
        step >= span.columnFrom &&
        step < span.columnTo
    : lane >= span.downColumnFrom &&
        lane < span.downColumnTo &&
        step >= span.downRowFrom &&
        step < span.downRowTo;
}

function firstFrom(values: Float64Array, value: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (values[middle] < value) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

function firstAbove(values: Float64Array, value: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (values[middle] <= value) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

function nearestOf(values: Float64Array, value: number): number {
  const above = firstFrom(values, value);
  if (above === 0) {
    return 0;
  }
  if (above === values.length) {
    return values.length - 1;
  }
  return value - values[above - 1] <= values[above] - value ? above - 1 : above;
}

function nodeAt(grid: Grid, point: Point): number {
  return (
    nearestOf(grid.ys, point.y) * grid.xs.length + nearestOf(grid.xs, point.x)
  );
}

function routedPath(
  grid: Grid,
  from: Anchor,
  to: Anchor,
  guide: readonly Point[] | undefined,
  held: readonly RouteEnd[],
): Point[] | undefined {
  const found = cheapestPath(
    grid,
    [
      {
        port: from.port,
        direction: from.side === undefined ? undefined : outward[from.side],
        cost: 0,
        side: from.side,
      },
    ],
    [
      {
        port: to.port,
        direction: to.side === undefined ? undefined : outward[to.side],
        cost: 0,
        side: to.side,
      },
    ],
    guide === undefined ? undefined : [from.port, ...guide, to.port],
    held,
  );
  if (found === undefined) {
    return undefined;
  }
  commit(grid, found.nodes);
  const points = found.nodes.map((node) => pointOf(grid, node));
  return [
    ...joined(from.port, points[0], from.side, false),
    ...points,
    ...joined(to.port, points[points.length - 1], to.side, true),
  ];
}

function joined(
  port: Point,
  node: Point,
  side: Side | undefined,
  arriving: boolean,
): Point[] {
  if (samePoint(port, node)) {
    return [];
  }
  const level = side === undefined || side === 'left' || side === 'right';
  const corner = level ? { x: node.x, y: port.y } : { x: port.x, y: node.y };
  return arriving ? [corner, port] : [port, corner];
}

function plainPath(from: Anchor, to: Anchor, index: RectIndex): Point[] {
  const start = from.port;
  const end = to.port;
  const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const shapes = [
    [start, { x: end.x, y: start.y }, end],
    [start, { x: start.x, y: end.y }, end],
    [start, { x: middle.x, y: start.y }, { x: middle.x, y: end.y }, end],
    [start, { x: start.x, y: middle.y }, { x: end.x, y: middle.y }, end],
  ];
  let best = shapes[0];
  let fewest = Number.POSITIVE_INFINITY;
  for (const shape of shapes) {
    const through = rectsCrossed(
      [from.point, ...shape, to.point],
      index,
      fewest,
    ).size;
    if (through < fewest) {
      best = shape;
      fewest = through;
    }
  }
  return best;
}

function rectsCrossed(
  points: readonly Point[],
  index: RectIndex,
  enough = Number.POSITIVE_INFINITY,
): Set<ElementId> {
  const through = new Set<ElementId>();
  points.slice(1).forEach((end, at) => {
    if (through.size >= enough) {
      return;
    }
    const start = points[at];
    const minX = Math.min(start.x, end.x);
    const maxX = Math.max(start.x, end.x);
    const minY = Math.min(start.y, end.y);
    const maxY = Math.max(start.y, end.y);
    for (const rect of nearby(index, minX, minY, maxX, maxY)) {
      if (
        minX < rect.maxX &&
        maxX > rect.minX &&
        minY < rect.maxY &&
        maxY > rect.minY
      ) {
        through.add(rect.id);
      }
    }
  });
  return through;
}

function pointOf(grid: Grid, node: number): Point {
  const width = grid.xs.length;
  return { x: grid.xs[node % width], y: grid.ys[Math.floor(node / width)] };
}

type Found = {
  readonly nodes: readonly number[];
  readonly start: Candidate;
  readonly goal: Candidate;
};

function cheapestPath(
  grid: Grid,
  starts: readonly Candidate[],
  goals: readonly Candidate[],
  guide: readonly Point[] | undefined,
  held: readonly RouteEnd[],
): Found | undefined {
  const holders = held.map((end) => holderOf(grid, end));
  const tries: (readonly [boolean, readonly Point[] | undefined])[] = [
    ...(guide === undefined ? [] : [[true, guide] as const]),
    [true, undefined],
    [false, undefined],
  ];
  for (const [sparse, within] of tries) {
    const found = searched(grid, starts, goals, sparse, within, holders);
    if (found !== undefined || grid.scratch.over) {
      return found;
    }
  }
  return undefined;
}

type Holder = {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly strict: boolean;
  readonly box: Span | undefined;
  readonly clear: Span | undefined;
};

function holderOf(grid: Grid, end: RouteEnd): Holder {
  if (end.kind === 'point') {
    const { x, y } = end.point;
    return {
      minX: x,
      minY: y,
      maxX: x,
      maxY: y,
      strict: true,
      box: undefined,
      clear: undefined,
    };
  }
  const rect = {
    id: end.element,
    minX: end.box.position.x,
    minY: end.box.position.y,
    maxX: end.box.position.x + end.box.size.width,
    maxY: end.box.position.y + end.box.size.height,
  };
  return {
    ...rect,
    strict: false,
    box: spanOf(grid, rect),
    clear: spanOf(grid, grown(rect, routeClearance)),
  };
}

function heldAt(
  bounds: Float64Array,
  edge: number,
  holders: readonly Holder[],
  box: boolean,
  across: boolean,
  lane: number,
  step: number,
): boolean {
  const at = edge * 4;
  const minX = bounds[at];
  const minY = bounds[at + 1];
  const maxX = bounds[at + 2];
  const maxY = bounds[at + 3];
  for (const holder of holders) {
    const own = box ? holder.box : holder.clear;
    if (own !== undefined && inSpan(own, across, lane, step)) {
      continue;
    }
    const inside = holder.strict
      ? minX < holder.minX &&
        holder.maxX < maxX &&
        minY < holder.minY &&
        holder.maxY < maxY
      : minX <= holder.minX &&
        holder.maxX <= maxX &&
        minY <= holder.minY &&
        holder.maxY <= maxY;
    if (inside) {
      return true;
    }
  }
  return false;
}

function searched(
  grid: Grid,
  starts: readonly Candidate[],
  goals: readonly Candidate[],
  sparse: boolean,
  guide: readonly Point[] | undefined,
  holders: readonly Holder[],
): Found | undefined {
  const { xs, ys, scratch, junction } = grid;
  const {
    cost,
    parent,
    origin,
    stamp,
    goal: goalMark,
    allowed,
    heap,
  } = scratch;
  const width = xs.length;
  const height = ys.length;
  scratch.search += 1;
  scratch.over = false;
  const search = scratch.search;
  const { work } = scratch;
  const left = work.share - work.states;
  const limit =
    work.states +
    Math.min(left, Math.floor((left * searchSpread) / Math.max(work.left, 1)));
  if (guide !== undefined) {
    guide.forEach((point, index) => {
      const next = guide[index + 1] ?? point;
      const lastColumn = firstAbove(xs, Math.max(point.x, next.x) + guideReach);
      const lastRow = firstAbove(ys, Math.max(point.y, next.y) + guideReach);
      for (
        let row = firstAbove(ys, Math.min(point.y, next.y) - guideReach);
        row < lastRow;
        row += 1
      ) {
        allowed.fill(
          search,
          row * width + firstAbove(xs, Math.min(point.x, next.x) - guideReach),
          row * width + lastColumn,
        );
      }
    });
  }
  const goalNodes = Int32Array.from(goals, (goal) => nodeAt(grid, goal.port));
  const goalXs = Float64Array.from(goalNodes, (node) => xs[node % width]);
  const goalYs = Float64Array.from(
    goalNodes,
    (node) => ys[Math.floor(node / width)],
  );
  const goalCosts = Float64Array.from(goals, (goal) => goal.cost);
  const arrivals = Int8Array.from(goals, (goal) =>
    goal.direction === undefined ? -1 : (goal.direction + 2) % 4,
  );
  const estimate = (node: number, direction: number): number => {
    const column = node % width;
    const x = xs[column];
    const y = ys[(node - column) / width];
    let least = Number.POSITIVE_INFINITY;
    for (let goal = 0; goal < goalNodes.length; goal += 1) {
      const dx = goalXs[goal] - x;
      const dy = goalYs[goal] - y;
      least = Math.min(
        least,
        goalCosts[goal] +
          Math.abs(dx) +
          Math.abs(dy) +
          bendCost * turnsLeft(dx, dy, direction, arrivals[goal]),
      );
    }
    return least;
  };
  for (const node of goalNodes) {
    goalMark[node] = search;
  }
  heap.clear();
  starts.forEach((start, index) => {
    const node = nodeAt(grid, start.port);
    const directions =
      start.direction === undefined ? [0, 1, 2, 3] : [start.direction];
    for (const direction of directions) {
      const state = node * 4 + direction;
      if (stamp[state] !== search || start.cost < cost[state]) {
        stamp[state] = search;
        cost[state] = start.cost;
        parent[state] = -1;
        origin[state] = index;
        heap.push(start.cost + estimate(node, direction), start.cost, state);
      }
    }
  });
  let best = Number.POSITIVE_INFINITY;
  let bestState = -1;
  let bestGoal = -1;
  while (heap.size > 0) {
    if (heap.topPriority() >= best) {
      break;
    }
    if (work.states >= limit) {
      scratch.over = true;
      break;
    }
    const pushed = heap.topSpent();
    const state = heap.pop();
    work.states += 1;
    const spent = cost[state];
    if (pushed > spent + pointTolerance) {
      continue;
    }
    const node = state >> 2;
    const direction = state & 3;
    for (let goal = 0; goal < goalNodes.length; goal += 1) {
      if (
        goalMark[node] === search &&
        goalNodes[goal] === node &&
        (arrivals[goal] < 0 || direction !== (arrivals[goal] + 2) % 4)
      ) {
        const total =
          spent +
          goalCosts[goal] +
          bendCost * turnsLeft(0, 0, direction, arrivals[goal]);
        if (total < best) {
          best = total;
          bestState = state;
          bestGoal = goal;
        }
      }
    }
    for (let turn = 0; turn < 4; turn += 1) {
      if (turn === (direction + 2) % 4) {
        continue;
      }
      const across = turn % 2 === 0;
      const forward = turn < 2;
      const stride = across ? (forward ? 1 : -1) : forward ? width : -width;
      const lineLength = across ? width : height;
      let place = across ? node % width : Math.floor(node / width);
      const lane = across ? Math.floor(node / width) : node % width;
      const edges = across ? grid.across : grid.down;
      const boxes = across ? grid.acrossBoxes : grid.downBoxes;
      const boxHull = across ? grid.boxHull?.across : grid.boxHull?.down;
      const clearHull = across ? grid.clearHull?.across : grid.clearHull?.down;
      const uses = across ? grid.acrossUse : grid.downUse;
      const opens = across ? grid.acrossOpen : grid.downOpen;
      const lengths = across ? grid.acrossLength : grid.downLength;
      const crossings = across ? grid.nodeDown : grid.nodeAcross;
      const laneStart = lane * (lineLength - 1);
      let current = node;
      let at = -1;
      let walked = 0;
      for (;;) {
        const nextPlace = forward ? place + 1 : place - 1;
        if (nextPlace < 0 || nextPlace >= lineLength) {
          break;
        }
        const edge = laneStart + (forward ? place : nextPlace);
        if (sparse && opens[edge] === 0) {
          break;
        }
        const next = current + stride;
        let weight = edges[edge];
        if (
          holders.length > 0 &&
          weight > 1 &&
          boxHull !== undefined &&
          clearHull !== undefined
        ) {
          const step = forward ? place : nextPlace;
          weight = weightOf(
            boxes[edge] > 0 &&
              !heldAt(boxHull, edge, holders, true, across, lane, step)
              ? 1
              : 0,
            heldAt(clearHull, edge, holders, false, across, lane, step) ? 0 : 1,
          );
        }
        walked +=
          lengths[forward ? place : nextPlace] *
            (weight + sharingFactor * uses[edge]) +
          (crossings[next] > 0 ? crossingCost : 0);
        if (guide !== undefined && allowed[next] !== search) {
          break;
        }
        place = nextPlace;
        current = next;
        if (!sparse || junction[next] > 0 || goalMark[next] === search) {
          at = next;
          break;
        }
      }
      if (at < 0) {
        continue;
      }
      const total = spent + walked + (turn === direction ? 0 : bendCost);
      const nextState = at * 4 + turn;
      if (
        stamp[nextState] !== search ||
        total < cost[nextState] - pointTolerance
      ) {
        stamp[nextState] = search;
        cost[nextState] = total;
        parent[nextState] = state;
        origin[nextState] = origin[state];
        heap.push(total + estimate(at, turn), total, nextState);
      }
    }
  }
  if (bestState < 0) {
    return undefined;
  }
  scratch.over = false;
  const stops: number[] = [];
  for (let state = bestState; state >= 0; state = parent[state]) {
    const node = state >> 2;
    if (stops.at(-1) !== node) {
      stops.push(node);
    }
  }
  stops.reverse();
  return {
    nodes: filled(stops, width),
    start: starts[origin[bestState]],
    goal: goals[bestGoal],
  };
}

function filled(stops: readonly number[], width: number): number[] {
  const nodes = stops.slice(0, 1);
  stops.slice(1).forEach((stop, index) => {
    const previous = stops[index];
    const sameRow = Math.floor(previous / width) === Math.floor(stop / width);
    const step = (sameRow ? 1 : width) * Math.sign(stop - previous);
    for (let node = previous + step; node !== stop; node += step) {
      nodes.push(node);
    }
    nodes.push(stop);
  });
  return nodes;
}

function turnsLeft(
  dx: number,
  dy: number,
  direction: number,
  arrival: number,
): number {
  const ahead = dx * stepX[direction] + dy * stepY[direction];
  const aside = stepX[direction] === 0 ? dx : dy;
  const forward = ahead >= -pointTolerance;
  if (arrival < 0) {
    if (!forward) {
      return 2;
    }
    return Math.abs(aside) <= pointTolerance ? 0 : 1;
  }
  if (arrival === direction) {
    if (!forward) {
      return 4;
    }
    return Math.abs(aside) <= pointTolerance ? 0 : 2;
  }
  if (arrival === (direction + 2) % 4) {
    return 2;
  }
  return forward && dx * stepX[arrival] + dy * stepY[arrival] >= -pointTolerance
    ? 1
    : 3;
}

function commit(grid: Grid, nodes: readonly number[]): void {
  const width = grid.xs.length;
  const height = grid.ys.length;
  nodes.slice(1).forEach((node, index) => {
    const previous = nodes[index];
    const column = previous % width;
    const row = Math.floor(previous / width);
    const nextColumn = node % width;
    const nextRow = Math.floor(node / width);
    if (row === nextRow) {
      grid.acrossUse[row * (width - 1) + Math.min(column, nextColumn)] += 1;
      grid.nodeAcross[previous] += 1;
      grid.nodeAcross[node] += 1;
    } else {
      grid.downUse[column * (height - 1) + Math.min(row, nextRow)] += 1;
      grid.nodeDown[previous] += 1;
      grid.nodeDown[node] += 1;
    }
  });
}

class Heap {
  private priorities = new Float64Array(1024);
  private spents = new Float64Array(1024);
  private states = new Int32Array(1024);
  private length = 0;

  get size(): number {
    return this.length;
  }

  clear(): void {
    this.length = 0;
  }

  topPriority(): number {
    return this.priorities[0];
  }

  topSpent(): number {
    return this.spents[0];
  }

  push(priority: number, spent: number, state: number): void {
    if (this.length === this.states.length) {
      this.grow();
    }
    let at = this.length;
    this.length += 1;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (!this.precedes(priority, spent, state, parent)) {
        break;
      }
      this.place(at, parent);
      at = parent;
    }
    this.priorities[at] = priority;
    this.spents[at] = spent;
    this.states[at] = state;
  }

  pop(): number {
    const top = this.states[0];
    this.length -= 1;
    const last = this.length;
    if (last > 0) {
      const priority = this.priorities[last];
      const spent = this.spents[last];
      const state = this.states[last];
      let at = 0;
      for (;;) {
        const left = at * 2 + 1;
        if (left >= last) {
          break;
        }
        const right = left + 1;
        const least = right < last && this.ahead(right, left) ? right : left;
        if (this.precedes(priority, spent, state, least)) {
          break;
        }
        this.place(at, least);
        at = least;
      }
      this.priorities[at] = priority;
      this.spents[at] = spent;
      this.states[at] = state;
    }
    return top;
  }

  private precedes(
    priority: number,
    spent: number,
    state: number,
    other: number,
  ): boolean {
    const otherPriority = this.priorities[other];
    if (priority !== otherPriority) {
      return priority < otherPriority;
    }
    const otherSpent = this.spents[other];
    if (spent !== otherSpent) {
      return spent > otherSpent;
    }
    return state < this.states[other];
  }

  private ahead(one: number, other: number): boolean {
    return this.precedes(
      this.priorities[one],
      this.spents[one],
      this.states[one],
      other,
    );
  }

  private place(to: number, from: number): void {
    this.priorities[to] = this.priorities[from];
    this.spents[to] = this.spents[from];
    this.states[to] = this.states[from];
  }

  private grow(): void {
    const priorities = new Float64Array(this.states.length * 2);
    const spents = new Float64Array(this.states.length * 2);
    const states = new Int32Array(this.states.length * 2);
    priorities.set(this.priorities);
    spents.set(this.spents);
    states.set(this.states);
    this.priorities = priorities;
    this.spents = spents;
    this.states = states;
  }
}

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

function nudged(
  lines: readonly (readonly Point[])[],
  rects: RectIndex,
): Point[][] {
  const simple = lines.map(squared);
  const through = new Map<number, Set<ElementId>>();
  const runs = simple.flatMap((line, index) => runsOf(line, index));
  const strays = (line: readonly Point[], index: number): boolean => {
    const points = squared(line);
    if (
      !points
        .slice(1)
        .every(
          (point, at) =>
            sameValue(point.x, points[at].x) ||
            sameValue(point.y, points[at].y),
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
    const before = through.get(index) ?? rectsCrossed(simple[index], rects);
    through.set(index, before);
    return [...rectsCrossed(points, rects)].some((id) => !before.has(id));
  };
  const kept = new Set<number>();
  let moved = simple;
  for (let round = 0; round < nudgeRounds; round += 1) {
    moved = spread(simple, runs, rects, kept);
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
  rects: RectIndex,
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
        spaced(group, simple, rects, placed);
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
    const across = sameValue(start.y, end.y);
    if (!across && !sameValue(start.x, end.x)) {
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
      run.high - run.low > pointTolerance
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
      if (shared > pointTolerance) {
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
  rects: RectIndex,
  placed: Map<Run, number>,
): void {
  const beyond = routeClearance * 2 * group.length + nudgeMargin + 1;
  const rooms = new Map(group.map((run) => [run, roomOf(run, rects, beyond)]));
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
  index: RectIndex,
  beyond: number,
): readonly [number, number] {
  let low = Number.NEGATIVE_INFINITY;
  let high = Number.POSITIVE_INFINITY;
  const near = run.across
    ? nearby(index, run.low, run.at - beyond, run.high, run.at + beyond)
    : nearby(index, run.at - beyond, run.low, run.at + beyond, run.high);
  for (const rect of near) {
    const from = run.across ? rect.minX : rect.minY;
    const to = run.across ? rect.maxX : rect.maxY;
    if (from >= run.high || to <= run.low) {
      continue;
    }
    const nearSide = run.across ? rect.minY : rect.minX;
    const far = run.across ? rect.maxY : rect.maxX;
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
  if (Math.abs(one.low - other.low) > pointTolerance) {
    const inner = one.low > other.low ? one : other;
    const sign = turnAt(inner, inner.low, lines);
    return inner === one ? sign : -sign;
  }
  if (Math.abs(one.high - other.high) > pointTolerance) {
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
  const corner = sameValue(coordinate, along) ? run.first : run.last;
  const neighbour =
    corner === run.first ? line[run.first - 1] : line[run.last + 1];
  if (neighbour === undefined) {
    return 0;
  }
  const value = run.across ? neighbour.y : neighbour.x;
  return value < run.at ? -1 : 1;
}
