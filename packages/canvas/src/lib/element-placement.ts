import {
  drawnElements,
  geometryLimits,
  type Diagram,
  type ElementBox,
  type ElementId,
  type Model,
  type Point,
} from '@saerskriven/model';
import { badgesByElement } from './badges.js';
import { flowBlocks } from './flow-blocks.js';
import { canvasNodeOf } from './layout.js';
import { nodeTextPlacement, textPlacementCorners } from './text-placement.js';
import { gridSpacing } from './tokens.js';

/** The way the flows of a layout run: from left to right, or from top to bottom. */
export type LayoutDirection = 'right' | 'down';

/**
 * What a layout of one diagram may change: the elements it moves, every
 * actor, process, store, note and box boundary the diagram draws where
 * `elements` is not given, a box boundary taking everything it holds with
 * it; the elements it keeps where they are whatever `elements` says; the
 * elements each box boundary is to hold, by the boundary's id, which move
 * with that boundary whatever `elements` says; and the way its flows run,
 * `right` unless given.
 */
export type PlacementOptions = {
  readonly elements?: ReadonlySet<ElementId> | undefined;
  readonly pinned?: ReadonlySet<ElementId> | undefined;
  readonly contain?: ReadonlyMap<ElementId, ReadonlySet<ElementId>> | undefined;
  readonly direction?: LayoutDirection | undefined;
};

/**
 * The work one call of {@link placeElements} may take up, counted in steps of
 * its sweeps and searches: `steps`, and `perElement` for each element the
 * diagram draws as a box, but never more than `ceiling`.
 */
export type PlacementBudget = {
  readonly steps: number;
  readonly perElement: number;
  readonly ceiling: number;
};

/** The budget {@link placeElements} works within. */
export const placementBudget: PlacementBudget = {
  steps: 1_000_000,
  perElement: 10_000,
  ceiling: 10_000_000,
};

/**
 * New boxes for the elements of `diagram` a layout moves, keyed by element
 * id, for a caller to store with `setElementBoxes` as given. Inside each box
 * boundary, and outside them all, the elements it may move are laid out in
 * layers along `direction`: each flow between two of them runs from one layer
 * to a later one where the flows allow, the order within each layer is chosen
 * to cross few flows, and each element is drawn level with those it shares
 * flows with where room allows. The room between layers grows with the labels
 * of the flows that cross it. Nested boundaries are laid out from the inside
 * out, each box boundary moved as one block with what it holds and sized to
 * fit it, its name included; inside one, an element with a flow from outside
 * is drawn toward its start and one with a flow to outside toward its end.
 * Every position falls on the studio's grid.
 *
 * Only `contain` changes which boundary holds what: an element it names, a box
 * boundary with everything it holds, goes inside the boundary named for it,
 * out of every box boundary that does not hold that one, unless it is inside
 * already. A caller checks the boxes for each it named, since one that may not
 * move, or that finds no clear place there, stays where it was. Otherwise an
 * element wholly inside a box boundary stays inside it and one outside stays
 * outside. An element no layout may move, pinned, left out of `elements`, or
 * held by a box boundary that overlaps another box boundary without holding it
 * or being held by it, stays where it is, a box the moved elements keep clear
 * of, also where it reaches into their boundary across its edge. A flow end
 * that is free, or drawn away from an element the diagram does not place,
 * keeps its point, so each box boundary keeps exactly the ends of that kind it
 * held: the moved blocks keep clear of those points, and a box boundary
 * holding one does not move. A box boundary that holds such an element or such
 * an end, or that a curve boundary crosses, keeps its top left corner and
 * grows to the right and down where what it holds needs more room, if it may
 * move, and keeps its size if it may not. A curve boundary has no inside and
 * does not move: the elements on each side of it are laid out apart, each
 * block kept on its own side. The block of moved elements in each boundary,
 * and on the drawing, is put where its elements were, or at the nearest place
 * clear of everything that stays, and where no such place is found within the
 * budget, or a boundary that cannot grow is too small, or growing it would
 * cover something outside it, a box reaching into it across its edge or a free
 * or away end included, or reach a curve boundary it did not, or a boundary
 * would need a size or place within 1,000 units of the model's geometry limits
 * or past them, the elements of that boundary and everything they hold keep
 * their places, so every box it gives is one a file can store. Once a
 * boundary's blocks, or the drawing's, are placed, each element there that
 * moved or grew is checked against the others and against what stays: a
 * boundary that grew over a box that then stayed where it was keeps its place
 * and size, and where a moved block meets a box that stays, the elements of
 * that boundary keep their places. Last, what each box boundary holds, the
 * elements wholly inside it and the free and away ends, is compared with what
 * it held and what `contain` puts in it, and the boundary and the elements
 * that differ are put back with all that moved with them, until nothing does,
 * or, after four rounds, every element is; so no case moves an element
 * `contain` does not name into or out of a boundary.
 *
 * Flows are not routed here: their bends stay as they are, for a caller to
 * route the drawing with `routeFlows` after storing the boxes. The same
 * diagram and options give the same boxes on every run and machine, and
 * running it again on what it gave moves nothing.
 */
export function placeElements(
  diagram: Diagram,
  model: Model,
  options: PlacementOptions = {},
): Map<ElementId, ElementBox> {
  return placementWork(diagram, model, options).boxes;
}

/**
 * The boxes {@link placeElements} gives, with `steps`, the work it took up,
 * which grows with the diagram but not with the speed of the machine.
 * `budget`, {@link placementBudget} unless given, bounds the rounds and the
 * searches: no round that reorders a layer or moves an element toward those
 * it shares flows with starts once three quarters of it are spent, so a layer
 * keeps the order of the last round that ran, and a block whose clear place is
 * not found before it is spent leaves its boundary as it was. A flow that
 * spans layers gets a point in each layer between only while those points,
 * at 64 steps each, fit in what is left of the three quarters, shorter flows
 * first; a flow left without them takes no part in ordering the layers or
 * pulling blocks level, so the points, and the memory they take, stay within
 * the budget however far flows reach. A round already started finishes, and
 * the passes outside the rounds count against it too: they grow with the
 * elements, the flows, the pairs of an element and a box boundary, the pairs
 * of a box boundary and an element that stays beside it or beside a boundary
 * holding it, and the pairs of an element that moved or grew and an element
 * near it, so `steps` can pass the budget by the work of one round and those
 * passes.
 */
export function placementWork(
  diagram: Diagram,
  model: Model,
  options: PlacementOptions = {},
  budget: PlacementBudget = placementBudget,
): { readonly boxes: Map<ElementId, ElementBox>; readonly steps: number } {
  const scene = sceneOf(diagram, model, options);
  const work: Work = {
    steps: scene.setup,
    total: Math.min(
      budget.ceiling,
      budget.steps + budget.perElement * scene.pieces.length,
    ),
  };
  for (const depth of containerDepths(scene)) {
    const level = sortedBy(
      depth,
      (one, other) =>
        Number(!scene.pieces[one].free) - Number(!scene.pieces[other].free) ||
        one - other,
    );
    for (const index of level) {
      laidOut(scene, index, work);
    }
  }
  laidOut(scene, root, work);
  heldAsBefore(scene, work);
  return { boxes: boxesOf(scene), steps: work.steps };
}

function containerDepths(scene: Scene): number[][] {
  const depths: number[][] = Array.from(
    {
      length:
        scene.pieces.reduce(
          (deepest, { depth }) => Math.max(deepest, depth),
          0,
        ) + 1,
    },
    () => [],
  );
  scene.pieces.forEach((piece, index) => {
    if (piece.container) {
      depths[piece.depth].push(index);
    }
  });
  return depths.map((_, at) => depths[depths.length - 1 - at]);
}

type Work = { steps: number; readonly total: number };

type Rect = {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
};

type Piece = {
  readonly id: ElementId;
  readonly name: string;
  readonly container: boolean;
  readonly held: Rect;
  readonly children: number[];
  parent: number;
  depth: number;
  arriving: boolean;
  regrouped: boolean;
  movable: boolean;
  free: boolean;
  growable: boolean;
  rect: Rect;
  offset: Point | undefined;
  moved: boolean;
};

type Curve = {
  readonly points: readonly Point[];
  readonly upright: boolean;
  readonly reach: Rect;
};

type Link = {
  readonly from: number;
  readonly to: number;
  readonly label: { readonly w: number; readonly h: number };
};

type Scene = {
  readonly pieces: Piece[];
  readonly top: number[];
  readonly curves: readonly Curve[];
  readonly fixed: readonly Point[];
  readonly links: ReadonlyMap<number, Link[]>;
  readonly direction: LayoutDirection;
  readonly setup: number;
};

const root = -1;

const outside = -2;

const noLabel = { w: 0, h: 0 };

const unlayered = -1;

const grid = gridSpacing;

const nodeGap = grid * 2;

const dummyGap = grid;

const leastLayerGap = grid * 4;

const mostLayerGap = grid * 12;

const labelMargin = grid * 2;

const boundaryPadding = grid * 2;

const keptClear = grid * 2;

const curveClearance = grid * 2;

const sweepRounds = 24;

const steadyRounds = 3;

const balanceRounds = 8;

const candidateReach = 40;

const sweepShare = 3 / 4;

const unbounded = geometryLimits.bound - grid * 40;

const dummyCost = 64;

const holdingPasses = 4;

function sceneOf(
  diagram: Diagram,
  model: Model,
  options: PlacementOptions,
): Scene {
  const drawn = drawnElements(model, diagram);
  const pieces: Piece[] = [];
  const curves: Curve[] = [];
  const indexOf = new Map<ElementId, number>();
  for (const element of drawn) {
    if (element.kind === 'flow') {
      continue;
    }
    if (element.kind === 'trust-boundary' && element.shape.kind === 'curve') {
      curves.push(curveOf(element.shape.waypoints));
      continue;
    }
    const box =
      element.kind === 'trust-boundary' && element.shape.kind === 'box'
        ? element.shape
        : 'position' in element
          ? element
          : undefined;
    if (box === undefined) {
      continue;
    }
    const held = {
      x: box.position.x,
      y: box.position.y,
      w: box.size.width,
      h: box.size.height,
    };
    indexOf.set(element.id, pieces.length);
    pieces.push({
      id: element.id,
      name: element.name,
      container: element.kind === 'trust-boundary',
      held,
      children: [],
      parent: root,
      depth: 0,
      arriving: false,
      regrouped: false,
      movable: false,
      free: false,
      growable: false,
      rect: held,
      offset: undefined,
      moved: false,
    });
  }
  const fixed = fixedEnds(drawn);
  let setup = drawn.length + nest(pieces);
  setup += regroup(pieces, options.contain, indexOf);
  const tangled = tangledBoxes(pieces);
  setup += tangled.steps;
  const top: number[] = [];
  pieces.forEach((piece, index) => {
    if (piece.parent === root) {
      top.push(index);
    } else {
      pieces[piece.parent].children.push(index);
    }
  });
  pieces.forEach((piece, index) => {
    piece.depth = depthOf(pieces, index);
    piece.regrouped = chainOf(pieces, index).some((at) => pieces[at].arriving);
  });
  const selected = selectedPieces(pieces, top, options, indexOf);
  pieces.forEach((piece, index) => {
    piece.movable =
      selected.has(index) &&
      options.pinned?.has(piece.id) !== true &&
      !withinTangle(pieces, index, tangled.boxes);
  });
  const byDepth = sortedBy(
    pieces.map((_, index) => index),
    (one, other) => pieces[other].depth - pieces[one].depth || one - other,
  );
  const settled = Array.from({ length: pieces.length }, () => true);
  for (const index of byDepth) {
    const piece = pieces[index];
    const whole =
      piece.movable && piece.children.every((child) => settled[child]);
    settled[index] = whole;
    if (piece.container) {
      const crossed = curves.some((curve) => curveMeets(curve, piece.held));
      const ends = fixedWithin(fixed, piece.held);
      setup += curves.length + ends.steps;
      piece.free = whole && !crossed && ends.points.length === 0;
      piece.growable = piece.movable && !piece.free;
      settled[index] = piece.free;
    }
  }
  return {
    pieces,
    top,
    curves,
    fixed,
    links: linksOf(drawn, indexOf, pieces, model),
    direction: options.direction ?? 'right',
    setup: setup + pieces.length,
  };
}

function fixedEnds(drawn: ReturnType<typeof drawnElements>): Point[] {
  const points = drawn.flatMap((element) =>
    element.kind === 'flow'
      ? [element.source, element.target].flatMap((end) =>
          end.kind === 'attached' ? [] : [end.position],
        )
      : [],
  );
  return sortedBy(points, (one, other) => one.x - other.x || one.y - other.y);
}

function fixedWithin(
  fixed: readonly Point[],
  rect: Rect,
): { readonly points: readonly number[]; readonly steps: number } {
  let low = 0;
  let high = fixed.length;
  let steps = 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    steps += 1;
    if (fixed[middle].x < rect.x) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  const points: number[] = [];
  for (
    let at = low;
    at < fixed.length && fixed[at].x <= rect.x + rect.w;
    at += 1
  ) {
    steps += 1;
    if (fixed[at].y >= rect.y && fixed[at].y <= rect.y + rect.h) {
      points.push(at);
    }
  }
  return { points, steps };
}

function fixedObstacles(scene: Scene, region: Rect, work: Work): Rect[] {
  const near = grown(region, keptClear);
  const obstacles: Rect[] = [];
  work.steps += 1;
  for (const point of scene.fixed) {
    if (point.x > near.x + near.w) {
      break;
    }
    work.steps += 1;
    if (point.x >= near.x && point.y >= near.y && point.y <= near.y + near.h) {
      obstacles.push(grown({ x: point.x, y: point.y, w: 0, h: 0 }, keptClear));
    }
  }
  return obstacles;
}

function curveOf(points: readonly Point[]): Curve {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return {
    points,
    upright: maxY - minY >= maxX - minX,
    reach: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
  };
}

function nest(pieces: Piece[]): number {
  const boxes = pieces
    .map((piece, index) => ({ piece, index }))
    .filter(({ piece }) => piece.container);
  pieces.forEach((piece, index) => {
    let best = root;
    for (const box of boxes) {
      if (
        box.index !== index &&
        holdsWhole(box.piece.held, piece.held) &&
        (!sameRect(box.piece.held, piece.held) || box.index < index) &&
        (best === root || area(box.piece.held) <= area(pieces[best].held)) &&
        !(
          best !== root &&
          area(box.piece.held) === area(pieces[best].held) &&
          box.index < best
        )
      ) {
        best = box.index;
      }
    }
    piece.parent = best;
  });
  return pieces.length * boxes.length;
}

function regroup(
  pieces: Piece[],
  contain: PlacementOptions['contain'],
  indexOf: ReadonlyMap<ElementId, number>,
): number {
  const before = pieces.map(({ parent }) => parent);
  const intoOf = new Map<number, number[]>();
  for (const [boundary, elements] of contain ?? []) {
    const into = indexOf.get(boundary);
    for (const element of elements) {
      const index = indexOf.get(element);
      if (into !== undefined && index !== undefined) {
        intoOf.set(index, [...(intoOf.get(index) ?? []), into]);
      }
    }
  }
  const named = sortedBy(
    [...intoOf].map(([index, into]) => ({
      index,
      into: sortedBy(into, (one, other) => one - other),
      depth: chainOf(pieces, index).length,
    })),
    (one, other) => one.depth - other.depth || one.index - other.index,
  );
  let steps = 0;
  let settled = named.length === 0;
  for (let pass = 0; !settled && pass <= intoOf.size; pass += 1) {
    settled = true;
    for (const { index, into, depth } of named) {
      const held = pieces[index].parent;
      const parent = parentFor(pieces, index, into, before[index]);
      pieces[index].parent = parent;
      pieces[index].arriving = parent !== before[index];
      settled &&= parent === held;
      steps += depth + into.length;
    }
  }
  if (turnedInsideOut(pieces, before)) {
    pieces.forEach((piece, index) => {
      piece.parent = before[index];
      piece.arriving = false;
    });
  }
  return steps;
}

function parentFor(
  pieces: Piece[],
  index: number,
  into: readonly number[],
  before: number,
): number {
  const { held } = pieces[index];
  pieces[index].parent = before;
  const above = chainOf(pieces, index).slice(1);
  const unmoved = above.every((at) => !pieces[at].arriving);
  const inside = into.every(
    (box) =>
      above.includes(box) ||
      (unmoved &&
        holdsWhole(pieces[box].held, held) &&
        !sameRect(pieces[box].held, held)),
  );
  return inside
    ? before
    : (into.find((box) => {
        const around = new Set(chainOf(pieces, box));
        return into.every((other) => around.has(other));
      }) ?? into[0]);
}

function turnedInsideOut(
  pieces: readonly Piece[],
  before: readonly number[],
): boolean {
  return pieces.some(
    ({ arriving }, index) =>
      arriving &&
      (insideItself(pieces, index) ||
        chainOf(pieces, index)
          .slice(1)
          .some((box) => {
            for (let at = before[box]; at !== root; at = before[at]) {
              if (at === index) {
                return true;
              }
            }
            return false;
          })),
  );
}

function chainOf(pieces: readonly Piece[], index: number): number[] {
  const chain: number[] = [];
  for (
    let at = index;
    at !== root && chain.length <= pieces.length;
    at = pieces[at].parent
  ) {
    chain.push(at);
  }
  return chain;
}

function insideItself(pieces: readonly Piece[], index: number): boolean {
  return chainOf(pieces, index).length > pieces.length;
}

function tangledBoxes(pieces: readonly Piece[]): {
  readonly boxes: ReadonlySet<number>;
  readonly steps: number;
} {
  const boxes = sortedBy(
    pieces
      .map((piece, index) => ({ piece, index }))
      .filter(({ piece }) => piece.container),
    (one, other) =>
      one.piece.held.x - other.piece.held.x || one.index - other.index,
  );
  const tangled = new Set<number>();
  let steps = boxes.length;
  boxes.forEach((one, at) => {
    for (
      let next = at + 1;
      next < boxes.length &&
      boxes[next].piece.held.x < one.piece.held.x + one.piece.held.w;
      next += 1
    ) {
      steps += 1;
      const other = boxes[next];
      if (
        overlaps(one.piece.held, other.piece.held) &&
        !holdsWhole(one.piece.held, other.piece.held) &&
        !holdsWhole(other.piece.held, one.piece.held)
      ) {
        tangled.add(one.index);
        tangled.add(other.index);
      }
    }
  });
  return { boxes: tangled, steps };
}

function withinTangle(
  pieces: readonly Piece[],
  index: number,
  tangled: ReadonlySet<number>,
): boolean {
  for (let at = index; at !== root; at = pieces[at].parent) {
    if (tangled.has(at)) {
      return true;
    }
  }
  return false;
}

function depthOf(pieces: readonly Piece[], index: number): number {
  let depth = 0;
  for (let at = pieces[index].parent; at !== root; at = pieces[at].parent) {
    depth += 1;
  }
  return depth;
}

function selectedPieces(
  pieces: readonly Piece[],
  top: readonly number[],
  { elements, contain }: PlacementOptions,
  indexOf: ReadonlyMap<ElementId, number>,
): ReadonlySet<number> {
  const chosen = new Set<number>();
  const take = (index: number): void => {
    chosen.add(index);
    for (const child of pieces[index].children) {
      take(child);
    }
  };
  if (elements === undefined) {
    top.forEach(take);
    return chosen;
  }
  const joined = [...(contain ?? [])].flatMap(([boundary, held]) => [
    boundary,
    ...held,
  ]);
  for (const id of [...elements, ...joined]) {
    const index = indexOf.get(id);
    if (index !== undefined) {
      take(index);
    }
  }
  return chosen;
}

function linksOf(
  drawn: ReturnType<typeof drawnElements>,
  indexOf: ReadonlyMap<ElementId, number>,
  pieces: readonly Piece[],
  model: Model,
): Map<number, Link[]> {
  const badges = badgesByElement(model);
  const links = new Map<number, Link[]>();
  for (const element of drawn) {
    if (
      element.kind !== 'flow' ||
      element.source.kind !== 'attached' ||
      element.target.kind !== 'attached'
    ) {
      continue;
    }
    const source = indexOf.get(element.source.element);
    const target = indexOf.get(element.target.element);
    if (source === undefined || target === undefined || source === target) {
      continue;
    }
    const [level, from, to] = sharedLevel(pieces, source, target);
    if (from === to) {
      continue;
    }
    const [block] = flowBlocks(element.name, badges.get(element.id));
    const label = { w: block.halfWidth * 2, h: block.halfHeight * 2 };
    const linked = (at: number, link: Link): void => {
      const held = links.get(at) ?? [];
      held.push(link);
      links.set(at, held);
    };
    linked(level, { from, to, label });
    for (let at = source; pieces[at].parent !== level; at = pieces[at].parent) {
      linked(pieces[at].parent, { from: at, to: outside, label: noLabel });
    }
    for (let at = target; pieces[at].parent !== level; at = pieces[at].parent) {
      linked(pieces[at].parent, { from: outside, to: at, label: noLabel });
    }
  }
  return links;
}

function sharedLevel(
  pieces: readonly Piece[],
  source: number,
  target: number,
): readonly [number, number, number] {
  let one = source;
  let other = target;
  while (pieces[one].depth > pieces[other].depth) {
    one = pieces[one].parent;
  }
  while (pieces[other].depth > pieces[one].depth) {
    other = pieces[other].parent;
  }
  while (pieces[one].parent !== pieces[other].parent) {
    one = pieces[one].parent;
    other = pieces[other].parent;
  }
  return [pieces[one].parent, one, other];
}

function laidOut(scene: Scene, level: number, work: Work): void {
  const { pieces } = scene;
  const children = level === root ? scene.top : pieces[level].children;
  if (level !== root && !pieces[level].movable && !hasMovable(scene, level)) {
    return;
  }
  const placedFree = children.filter(
    (child) =>
      pieces[child].movable && (!pieces[child].container || pieces[child].free),
  );
  if (level !== root && pieces[level].free) {
    freeLaidOut(scene, level, placedFree, work);
    return;
  }
  const growable = level !== root && pieces[level].growable;
  work.steps += children.length;
  if (
    placedFree.length === 0 &&
    !growable &&
    children.every((child) => !shifted(pieces[child]))
  ) {
    return;
  }
  const around = level === root ? [] : stayingAround(scene, level, work);
  if (
    (placedFree.length > 0 &&
      !blocksPlaced(scene, level, placedFree, around, work)) ||
    untangled(scene, level, around, work)
  ) {
    return;
  }
  if (growable) {
    grownToFit(scene, level, children, around, work);
  }
}

function blocksPlaced(
  scene: Scene,
  level: number,
  placedFree: readonly number[],
  around: readonly Rect[],
  work: Work,
): boolean {
  const { pieces } = scene;
  const children = level === root ? scene.top : pieces[level].children;
  const kept = children.filter((child) => !placedFree.includes(child));
  const region = regionOf(scene, level);
  const curves = scene.curves.filter(
    (curve) => level === root || curveMeets(curve, pieces[level].rect),
  );
  const obstacles = [
    ...kept.map((child) => grown(pieces[child].rect, keptClear)),
    ...around
      .filter((rect) => overlaps(rect, pieces[level].rect))
      .map((rect) => grown(rect, keptClear)),
    ...fixedObstacles(scene, region, work),
  ];
  const groups = sidedGroups(scene, placedFree, curves);
  for (const group of groups) {
    const block = blockOf(scene, level, group.members, work);
    const anchor = anchorOf(scene, group.members, region);
    const spot = clearSpot(
      block.size,
      anchor,
      region,
      obstacles,
      curves,
      group.sides,
      scene.direction,
      work,
    );
    if (spot === undefined) {
      reverted(scene, level);
      return false;
    }
    group.members.forEach((member, at) => {
      placedAt(scene, member, {
        x: spot.x + block.at[at].x,
        y: spot.y + block.at[at].y,
      });
    });
    obstacles.push(grown({ x: spot.x, y: spot.y, ...block.size }, keptClear));
  }
  return true;
}

function staying(piece: Piece): boolean {
  return !piece.movable || (piece.container && !piece.free);
}

function shifted(piece: Piece): boolean {
  return !sameRect(piece.rect, piece.held);
}

function stayingAround(scene: Scene, level: number, work: Work): Rect[] {
  const { pieces } = scene;
  const found: Rect[] = [];
  for (let inner = level; inner !== root; inner = pieces[inner].parent) {
    const at = pieces[inner].parent;
    const siblings = at === root ? scene.top : pieces[at].children;
    work.steps += siblings.length;
    for (const sibling of siblings) {
      if (sibling !== inner && staying(pieces[sibling])) {
        found.push(pieces[sibling].rect);
      }
    }
  }
  return found;
}

function untangled(
  scene: Scene,
  level: number,
  around: readonly Rect[],
  work: Work,
): boolean {
  const { pieces } = scene;
  const children = level === root ? scene.top : pieces[level].children;
  for (;;) {
    const clashes = clashesAmong(scene, children, around, work);
    if (clashes.length === 0) {
      return false;
    }
    const grownOnes = new Set<number>();
    for (const pair of clashes) {
      const own = pair.filter(
        (at) => at !== outside && pieces[at].growable && shifted(pieces[at]),
      );
      if (own.length === 0) {
        reverted(scene, level);
        return true;
      }
      grownOnes.add(Math.max(...own));
    }
    for (const child of sortedBy([...grownOnes], (one, other) => one - other)) {
      reverted(scene, child);
    }
  }
}

function clashesAmong(
  scene: Scene,
  children: readonly number[],
  around: readonly Rect[],
  work: Work,
): (readonly [number, number])[] {
  const { pieces } = scene;
  const changed = children.filter((child) => shifted(pieces[child]));
  work.steps += children.length;
  if (changed.length === 0) {
    return [];
  }
  const reach = changed
    .map((child) => pieces[child].rect)
    .reduce((one, other) => {
      const x = Math.min(one.x, other.x);
      const y = Math.min(one.y, other.y);
      return {
        x,
        y,
        w: Math.max(one.x + one.w, other.x + other.w) - x,
        h: Math.max(one.y + one.h, other.y + other.h) - y,
      };
    });
  const items = sortedBy(
    [
      ...children
        .filter((child) => overlaps(pieces[child].rect, reach))
        .map((child) => ({
          key: child,
          rect: pieces[child].rect,
          changed: shifted(pieces[child]),
        })),
      ...around
        .filter((rect) => overlaps(rect, reach))
        .map((rect) => ({ key: outside, rect, changed: false })),
    ],
    (one, other) =>
      one.rect.x - other.rect.x ||
      one.rect.y - other.rect.y ||
      one.key - other.key ||
      one.rect.w - other.rect.w ||
      one.rect.h - other.rect.h,
  );
  work.steps += around.length + items.length;
  const clashes: (readonly [number, number])[] = [];
  items.forEach((one, at) => {
    for (
      let next = at + 1;
      next < items.length && items[next].rect.x < one.rect.x + one.rect.w;
      next += 1
    ) {
      work.steps += 1;
      const other = items[next];
      if ((one.changed || other.changed) && overlaps(one.rect, other.rect)) {
        clashes.push([one.key, other.key]);
      }
    }
  });
  return clashes;
}

function hasMovable(scene: Scene, level: number): boolean {
  return scene.pieces[level].children.some(
    (child) => scene.pieces[child].movable,
  );
}

function freeLaidOut(
  scene: Scene,
  level: number,
  members: readonly number[],
  work: Work,
): void {
  const piece = scene.pieces[level];
  if (members.length === 0) {
    return;
  }
  const block = blockOf(scene, level, members, work);
  const width = snappedUp(block.size.w + boundaryPadding * 2);
  const top = headroom(piece, width);
  const height = snappedUp(top + block.size.h + boundaryPadding);
  if (width > unbounded || height > unbounded) {
    reverted(scene, level);
    unsettled(scene, level);
    return;
  }
  piece.rect = {
    x: piece.rect.x,
    y: piece.rect.y,
    w: width,
    h: height,
  };
  members.forEach((member, at) => {
    const child = scene.pieces[member];
    child.offset = {
      x: boundaryPadding + block.at[at].x,
      y: top + block.at[at].y,
    };
  });
}

function unsettled(scene: Scene, level: number): void {
  const { pieces } = scene;
  for (let at = pieces[level].parent; at !== root; at = pieces[at].parent) {
    if (pieces[at].free) {
      pieces[at].free = false;
      pieces[at].growable = pieces[at].movable;
    }
  }
}

function headroom(piece: Piece, width: number): number {
  const node = canvasNodeOf(
    {
      kind: 'trust-boundary',
      id: piece.id,
      name: piece.name,
      description: '',
      outOfScope: false,
      reasonOutOfScope: '',
      shape: {
        kind: 'box',
        position: { x: 0, y: 0 },
        size: { width, height: piece.held.h },
      },
    },
    undefined,
  );
  const corners =
    node === undefined ? [] : textPlacementCorners(nodeTextPlacement(node));
  const bottom = corners.at(-1)?.y ?? 0;
  return Math.max(boundaryPadding, snappedUp(bottom + grid));
}

function regionOf(scene: Scene, level: number): Rect {
  if (level === root) {
    return {
      x: -unbounded,
      y: -unbounded,
      w: unbounded * 2,
      h: unbounded * 2,
    };
  }
  const piece = scene.pieces[level];
  const left = snappedUp(piece.rect.x + boundaryPadding);
  const top = snappedUp(piece.rect.y + headroom(piece, piece.rect.w));
  const right = piece.growable
    ? unbounded
    : snappedDown(piece.rect.x + piece.rect.w - boundaryPadding);
  const bottom = piece.growable
    ? unbounded
    : snappedDown(piece.rect.y + piece.rect.h - boundaryPadding);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

type Group = {
  readonly members: number[];
  readonly sides: readonly number[];
};

function sidedGroups(
  scene: Scene,
  members: readonly number[],
  curves: readonly Curve[],
): Group[] {
  const groups = new Map<string, Group>();
  for (const member of members) {
    const sides = curves.map((curve) =>
      sideOf(curve, centreOf(scene.pieces[member].held)),
    );
    const key = sides.join(',');
    const group = groups.get(key) ?? { members: [], sides };
    group.members.push(member);
    groups.set(key, group);
  }
  return [...groups.values()];
}

function anchorOf(
  scene: Scene,
  members: readonly number[],
  region: Rect,
): Point {
  const rects = members
    .filter((member) => !scene.pieces[member].arriving)
    .map((member) => scene.pieces[member].held);
  return rects.length === 0
    ? { x: region.x, y: region.y }
    : {
        x: Math.max(region.x, snapped(Math.min(...rects.map(({ x }) => x)))),
        y: Math.max(region.y, snapped(Math.min(...rects.map(({ y }) => y)))),
      };
}

function placedAt(scene: Scene, index: number, at: Point): void {
  const piece = scene.pieces[index];
  piece.rect = { ...piece.rect, x: at.x, y: at.y };
  piece.offset = undefined;
  piece.moved = true;
}

function reverted(scene: Scene, level: number): void {
  const undo = (index: number): void => {
    const piece = scene.pieces[index];
    piece.rect = piece.held;
    piece.offset = undefined;
    piece.moved = false;
    piece.movable = false;
    for (const child of piece.children) {
      undo(child);
    }
  };
  if (level === root) {
    scene.top.forEach(undo);
  } else {
    undo(level);
  }
}

function grownToFit(
  scene: Scene,
  level: number,
  children: readonly number[],
  around: readonly Rect[],
  work: Work,
): void {
  const { pieces } = scene;
  const piece = pieces[level];
  const reach = children
    .filter((child) => pieces[child].moved)
    .map((child) => pieces[child].rect);
  const right = Math.max(...reach.map(({ x, w }) => x + w), piece.rect.x);
  const bottom = Math.max(...reach.map(({ y, h }) => y + h), piece.rect.y);
  const rect = {
    x: piece.rect.x,
    y: piece.rect.y,
    w: Math.max(
      piece.rect.w,
      snappedUp(right + boundaryPadding - piece.rect.x),
    ),
    h: Math.max(
      piece.rect.h,
      snappedUp(bottom + boundaryPadding - piece.rect.y),
    ),
  };
  if (rect.w === piece.rect.w && rect.h === piece.rect.h) {
    return;
  }
  const parent = piece.parent;
  const curved = scene.curves.some(
    (curve) => curveMeets(curve, rect) && !curveMeets(curve, piece.rect),
  );
  const ends = fixedWithin(scene.fixed, rect);
  const held = fixedWithin(scene.fixed, piece.rect);
  work.steps += around.length + scene.curves.length + ends.steps + held.steps;
  const outgrown =
    around.some((other) => overlaps(rect, other)) ||
    curved ||
    ends.points.length !== held.points.length ||
    rect.x + rect.w > unbounded ||
    rect.y + rect.h > unbounded ||
    (parent !== root &&
      !pieces[parent].growable &&
      !pieces[parent].free &&
      !holdsWhole(pieces[parent].rect, rect));
  if (outgrown) {
    reverted(scene, level);
    return;
  }
  piece.rect = rect;
  piece.moved = true;
}

type Block = {
  readonly at: readonly Point[];
  readonly size: { readonly w: number; readonly h: number };
};

function blockOf(
  scene: Scene,
  level: number,
  members: readonly number[],
  work: Work,
): Block {
  const local = new Map(members.map((member, at) => [member, at]));
  local.set(outside, members.length);
  const links = (scene.links.get(level) ?? []).flatMap((link) => {
    const from = local.get(link.from);
    const to = local.get(link.to);
    if (from === undefined || to === undefined) {
      return [];
    }
    return [
      {
        from,
        to: link.to === outside ? members.length + 1 : to,
        label: link.label,
      },
    ];
  });
  return layered(
    members.map((member) => scene.pieces[member].rect),
    links,
    scene.direction,
    work,
  );
}

type LayerNode = {
  readonly along: number;
  readonly across: number;
  readonly dummy: boolean;
  readonly key: number;
  layer: number;
};

type Segment = {
  readonly upper: number;
  readonly lower: number;
  readonly weight: number;
};

function layered(
  boxes: readonly Rect[],
  links: readonly Link[],
  direction: LayoutDirection,
  work: Work,
): Block {
  const count = boxes.length + 2;
  const nodes: LayerNode[] = [
    ...boxes.map((box, index) => ({
      along: direction === 'right' ? box.w : box.h,
      across: direction === 'right' ? box.h : box.w,
      dummy: false,
      key: index,
      layer: 0,
    })),
    ...[-1, count].map((key) => ({
      along: 0,
      across: 0,
      dummy: true,
      key,
      layer: 0,
    })),
  ];
  const pairs = joinedPairs(links, count);
  const edges = acyclic(pairs, count);
  assignLayers(nodes, edges, count);
  const { segments, gaps } = withDummies(nodes, edges, direction, work);
  const layers = layerLists(nodes);
  work.steps += nodes.length + segments.length;
  const orders = orderedLayers(nodes, layers, segments, work);
  const across = balanced(nodes, orders, segments, work);
  const thickness = orders.map((order) =>
    Math.max(
      0,
      ...order.flatMap((node) =>
        nodes[node].dummy ? [] : [nodes[node].along],
      ),
    ),
  );
  const starts: number[] = [];
  thickness.forEach((thick, layer) => {
    starts.push(
      layer === 0
        ? 0
        : starts[layer - 1] +
            thickness[layer - 1] +
            layerGap(gaps.get(layer - 1) ?? 0),
    );
  });
  const placed = boxes.map((_, index) => {
    const node = nodes[index];
    const along = starts[node.layer] + (thickness[node.layer] - node.along) / 2;
    const side = across[index] - node.across / 2;
    return direction === 'right'
      ? { x: along, y: side }
      : { x: side, y: along };
  });
  const minX = Math.min(...placed.map(({ x }) => x));
  const minY = Math.min(...placed.map(({ y }) => y));
  const at = placed.map(({ x, y }) => ({
    x: snapped(x - minX),
    y: snapped(y - minY),
  }));
  return {
    at,
    size: {
      w: Math.max(...at.map(({ x }, index) => x + boxes[index].w)),
      h: Math.max(...at.map(({ y }, index) => y + boxes[index].h)),
    },
  };
}

type Pair = {
  readonly from: number;
  readonly to: number;
  readonly weight: number;
  readonly label: { readonly w: number; readonly h: number };
};

function joinedPairs(links: readonly Link[], count: number): Pair[] {
  const byKey = new Map<number, Pair>();
  for (const link of links) {
    const [from, to] =
      link.from < link.to ? [link.from, link.to] : [link.to, link.from];
    const key = from * count + to;
    const held = byKey.get(key);
    byKey.set(
      key,
      held === undefined
        ? { from: link.from, to: link.to, weight: 1, label: link.label }
        : {
            ...held,
            weight: held.weight + 1,
            label: {
              w: Math.max(held.label.w, link.label.w),
              h: Math.max(held.label.h, link.label.h),
            },
          },
    );
  }
  return sortedBy([...byKey.entries()], ([one], [other]) => one - other).map(
    ([, pair]) => pair,
  );
}

function acyclic(pairs: readonly Pair[], count: number): Pair[] {
  const out = Array.from({ length: count }, () => [] as number[]);
  pairs.forEach((pair, index) => {
    out[pair.from].push(index);
  });
  for (const list of out) {
    list.sort((one, other) => pairs[one].to - pairs[other].to || one - other);
  }
  const state = new Uint8Array(count);
  const flipped = new Uint8Array(pairs.length);
  for (let start = 0; start < count; start += 1) {
    if (state[start] !== 0) {
      continue;
    }
    const stack: [number, number][] = [[start, 0]];
    state[start] = 1;
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const [node, next] = top;
      if (next >= out[node].length) {
        state[node] = 2;
        stack.pop();
        continue;
      }
      top[1] = next + 1;
      const edge = out[node][next];
      const to = pairs[edge].to;
      if (state[to] === 1) {
        flipped[edge] = 1;
      } else if (state[to] === 0) {
        state[to] = 1;
        stack.push([to, 0]);
      }
    }
  }
  return pairs.map((pair, index) =>
    flipped[index] === 1 ? { ...pair, from: pair.to, to: pair.from } : pair,
  );
}

function assignLayers(
  nodes: LayerNode[],
  edges: readonly Pair[],
  count: number,
): void {
  const incoming = Array.from({ length: count }, () => 0);
  const out = Array.from({ length: count }, () => [] as number[]);
  const into = Array.from({ length: count }, () => [] as number[]);
  for (const edge of edges) {
    incoming[edge.to] += 1;
    out[edge.from].push(edge.to);
    into[edge.to].push(edge.from);
  }
  const ready = nodes
    .map((_, index) => index)
    .filter((index) => incoming[index] === 0);
  const sorted: number[] = [];
  for (let at = 0; at < ready.length; at += 1) {
    const node = ready[at];
    sorted.push(node);
    for (const to of out[node]) {
      incoming[to] -= 1;
      if (incoming[to] === 0) {
        ready.push(to);
      }
    }
  }
  const layer = Array.from({ length: count }, () => 0);
  for (const node of sorted) {
    for (const to of out[node]) {
      layer[to] = Math.max(layer[to], layer[node] + 1);
    }
  }
  for (let at = sorted.length - 1; at >= 0; at -= 1) {
    const node = sorted[at];
    if (into[node].length === 0 && out[node].length > 0) {
      layer[node] = Math.min(...out[node].map((to) => layer[to])) - 1;
    }
  }
  const joined = (index: number): boolean =>
    out[index].length > 0 || into[index].length > 0;
  const sizes: number[] = [];
  nodes.forEach((_, index) => {
    if (joined(index)) {
      sizes[layer[index]] = (sizes[layer[index]] ?? 0) + 1;
    }
  });
  for (let at = 0; at < sizes.length; at += 1) {
    sizes[at] = sizes[at] ?? 0;
  }
  const cap = Math.max(Math.ceil(Math.sqrt(count)), ...sizes);
  nodes.forEach((node, index) => {
    if (joined(index)) {
      node.layer = layer[index];
      return;
    }
    if (node.dummy) {
      node.layer = unlayered;
      return;
    }
    let least = -1;
    sizes.forEach((size, at) => {
      if (size < cap && (least === -1 || size < sizes[least])) {
        least = at;
      }
    });
    if (least === -1) {
      least = sizes.length;
      sizes.push(0);
    }
    sizes[least] += 1;
    node.layer = least;
  });
}

function withDummies(
  nodes: LayerNode[],
  edges: readonly Pair[],
  direction: LayoutDirection,
  work: Work,
): { segments: Segment[]; gaps: Map<number, number> } {
  const segments: Segment[] = [];
  const gaps = new Map<number, number>();
  const need = (pair: Pair): number =>
    (direction === 'right' ? pair.label.w : pair.label.h) + labelMargin * 2;
  const spanOf = (edge: Pair): number =>
    nodes[edge.to].layer - nodes[edge.from].layer - 1;
  const long = sortedBy(
    edges.flatMap((edge, index) => (spanOf(edge) > 0 ? [index] : [])),
    (one, other) => spanOf(edges[one]) - spanOf(edges[other]) || one - other,
  );
  work.steps += edges.length + long.length;
  let room = Math.floor(
    Math.max(0, work.total * sweepShare - work.steps) / dummyCost,
  );
  const passed = new Uint8Array(edges.length);
  for (const index of long) {
    const span = spanOf(edges[index]);
    if (span > room) {
      break;
    }
    room -= span;
    passed[index] = 1;
  }
  edges.forEach((edge, index) => {
    const gap = nodes[edge.from].layer;
    gaps.set(gap, Math.max(gaps.get(gap) ?? 0, need(edge)));
    if (spanOf(edge) > 0 && passed[index] === 0) {
      return;
    }
    let upper = edge.from;
    const last = nodes[edge.to].layer;
    for (let layer = nodes[edge.from].layer + 1; layer < last; layer += 1) {
      const dummy = nodes.length;
      nodes.push({
        along: 0,
        across: 0,
        dummy: true,
        key: nodes[edge.from].key + (layer - nodes[edge.from].layer) / 1024,
        layer,
      });
      segments.push({ upper, lower: dummy, weight: edge.weight });
      upper = dummy;
    }
    segments.push({ upper, lower: edge.to, weight: edge.weight });
  });
  return { segments, gaps };
}

function layerGap(need: number): number {
  return Math.min(mostLayerGap, Math.max(leastLayerGap, snappedUp(need)));
}

function layerLists(nodes: readonly LayerNode[]): number[][] {
  const layers: number[][] = [];
  nodes.forEach((node, index) => {
    if (node.layer !== unlayered) {
      (layers[node.layer] ??= []).push(index);
    }
  });
  for (let at = 0; at < layers.length; at += 1) {
    layers[at] = layers[at] ?? [];
  }
  return layers.map((layer) =>
    sortedBy(
      [...layer],
      (one, other) => nodes[one].key - nodes[other].key || one - other,
    ),
  );
}

function orderedLayers(
  nodes: readonly LayerNode[],
  layers: number[][],
  segments: readonly Segment[],
  work: Work,
): number[][] {
  const above = Array.from({ length: nodes.length }, () => [] as Segment[]);
  const below = Array.from({ length: nodes.length }, () => [] as Segment[]);
  for (const segment of segments) {
    above[segment.lower].push(segment);
    below[segment.upper].push(segment);
  }
  const position = new Float64Array(nodes.length);
  const place = (order: readonly number[]): void => {
    order.forEach((node, at) => {
      position[node] = at;
    });
  };
  layers.forEach(place);
  let current = layers.map((layer) => [...layer]);
  let best = current.map((layer) => [...layer]);
  let fewest = crossings(current, below, position, work);
  let steady = 0;
  for (let round = 0; round < sweepRounds; round += 1) {
    if (work.steps >= work.total * sweepShare) {
      break;
    }
    for (let layer = 1; layer < current.length; layer += 1) {
      current[layer] = swept(current[layer], above, position, 'upper', work);
      place(current[layer]);
    }
    for (let layer = current.length - 2; layer >= 0; layer -= 1) {
      current[layer] = swept(current[layer], below, position, 'lower', work);
      place(current[layer]);
    }
    const crossed = crossings(current, below, position, work);
    if (crossed < fewest) {
      fewest = crossed;
      best = current.map((layer) => [...layer]);
      steady = 0;
    } else {
      steady += 1;
      if (steady >= steadyRounds) {
        break;
      }
    }
  }
  current = best;
  current.forEach(place);
  return current;
}

function swept(
  layer: readonly number[],
  links: readonly (readonly Segment[])[],
  position: Float64Array,
  end: 'upper' | 'lower',
  work: Work,
): number[] {
  const centre = new Map<number, number>();
  for (const node of layer) {
    const near = links[node];
    work.steps += near.length + 1;
    if (near.length === 0) {
      centre.set(node, position[node]);
      continue;
    }
    let sum = 0;
    let weight = 0;
    for (const segment of near) {
      sum += position[segment[end]] * segment.weight;
      weight += segment.weight;
    }
    centre.set(node, sum / weight);
  }
  return sortedBy(
    [...layer],
    (one, other) =>
      (centre.get(one) ?? 0) - (centre.get(other) ?? 0) ||
      position[one] - position[other],
  );
}

function crossings(
  layers: readonly (readonly number[])[],
  below: readonly (readonly Segment[])[],
  position: Float64Array,
  work: Work,
): number {
  let total = 0;
  for (let layer = 0; layer + 1 < layers.length; layer += 1) {
    const between = sortedBy(
      layers[layer].flatMap((node) => below[node]),
      (one, other) =>
        position[one.upper] - position[other.upper] ||
        position[one.lower] - position[other.lower],
    );
    const size = layers[layer + 1].length;
    const tree = new Float64Array(size + 1);
    let seen = 0;
    for (const segment of between) {
      const at = position[segment.lower];
      let upTo = 0;
      for (let index = at + 1; index > 0; index -= index & -index) {
        upTo += tree[index];
      }
      total += (seen - upTo) * segment.weight;
      for (let index = at + 1; index <= size; index += index & -index) {
        tree[index] += segment.weight;
      }
      seen += segment.weight;
    }
    work.steps += between.length * (1 + Math.ceil(Math.log2(size + 1)));
  }
  return total;
}

function balanced(
  nodes: readonly LayerNode[],
  orders: readonly (readonly number[])[],
  segments: readonly Segment[],
  work: Work,
): Float64Array {
  const above = Array.from({ length: nodes.length }, () => [] as number[]);
  const below = Array.from({ length: nodes.length }, () => [] as number[]);
  for (const segment of segments) {
    above[segment.lower].push(segment.upper);
    below[segment.upper].push(segment.lower);
  }
  const across = new Float64Array(nodes.length);
  for (const order of orders) {
    let at = 0;
    order.forEach((node, index) => {
      if (index > 0) {
        at += separation(nodes[order[index - 1]], nodes[node]);
      }
      across[node] = at;
    });
  }
  const pull = (
    order: readonly number[],
    near: readonly (readonly number[])[],
  ) => {
    const wanted = order.map((node) => {
      const links = near[node];
      if (links.length === 0) {
        return across[node];
      }
      let sum = 0;
      for (const other of links) {
        sum += across[other];
      }
      return sum / links.length;
    });
    const weights = order.map((node) =>
      near[node].length === 0 ? 0.01 : nodes[node].dummy ? 2 : 1,
    );
    const gaps = order
      .slice(1)
      .map((node, index) => separation(nodes[order[index]], nodes[node]));
    const settledAt = isotonic(wanted, weights, gaps);
    order.forEach((node, index) => {
      across[node] = settledAt[index];
    });
    work.steps += order.length;
  };
  const both = nodes.map((_, index) => [...above[index], ...below[index]]);
  for (let round = 0; round < balanceRounds; round += 1) {
    if (work.steps >= work.total * sweepShare) {
      break;
    }
    for (let layer = 1; layer < orders.length; layer += 1) {
      pull(orders[layer], above);
    }
    for (let layer = orders.length - 2; layer >= 0; layer -= 1) {
      pull(orders[layer], below);
    }
  }
  for (const order of orders) {
    pull(order, both);
  }
  hugged(nodes, orders, both, across);
  return across;
}

function hugged(
  nodes: readonly LayerNode[],
  orders: readonly (readonly number[])[],
  links: readonly (readonly number[])[],
  across: Float64Array,
): void {
  const linked = (node: number): boolean => links[node].length > 0;
  const held = orders.flat().filter(linked);
  const centre =
    held.length === 0
      ? 0
      : held.reduce((sum, node) => sum + across[node], 0) / held.length;
  for (const order of orders) {
    const first = order.findIndex(linked);
    if (first === -1) {
      let at = 0;
      order.forEach((node, index) => {
        if (index > 0) {
          at += separation(nodes[order[index - 1]], nodes[node]);
        }
        across[node] = at;
      });
      const shift = centre - at / 2;
      for (const node of order) {
        across[node] += shift;
      }
      continue;
    }
    let last = order.length - 1;
    while (!linked(order[last])) {
      last -= 1;
    }
    for (let index = first - 1; index >= 0; index -= 1) {
      across[order[index]] =
        across[order[index + 1]] -
        separation(nodes[order[index]], nodes[order[index + 1]]);
    }
    for (let index = last + 1; index < order.length; index += 1) {
      across[order[index]] =
        across[order[index - 1]] +
        separation(nodes[order[index - 1]], nodes[order[index]]);
    }
  }
}

function separation(one: LayerNode, other: LayerNode): number {
  return (
    one.across / 2 +
    other.across / 2 +
    (one.dummy || other.dummy ? dummyGap : nodeGap)
  );
}

function isotonic(
  wanted: readonly number[],
  weights: readonly number[],
  gaps: readonly number[],
): number[] {
  const offsets: number[] = [0];
  gaps.forEach((gap, index) => {
    offsets.push(offsets[index] + gap);
  });
  const values: number[] = [];
  const masses: number[] = [];
  const lengths: number[] = [];
  wanted.forEach((value, index) => {
    values.push(value - offsets[index]);
    masses.push(weights[index]);
    lengths.push(1);
    while (
      values.length > 1 &&
      values[values.length - 2] > values[values.length - 1]
    ) {
      const mass = masses[masses.length - 2] + masses[masses.length - 1];
      const pooled =
        (values[values.length - 2] * masses[masses.length - 2] +
          values[values.length - 1] * masses[masses.length - 1]) /
        mass;
      const length = lengths[lengths.length - 2] + lengths[lengths.length - 1];
      values.splice(-2, 2, pooled);
      masses.splice(-2, 2, mass);
      lengths.splice(-2, 2, length);
    }
  });
  const settled: number[] = [];
  values.forEach((value, block) => {
    for (let at = 0; at < lengths[block]; at += 1) {
      settled.push(value + offsets[settled.length]);
    }
  });
  return settled;
}

function clearSpot(
  size: { readonly w: number; readonly h: number },
  anchor: Point,
  region: Rect,
  obstacles: readonly Rect[],
  curves: readonly Curve[],
  sides: readonly number[],
  direction: LayoutDirection,
  work: Work,
): Point | undefined {
  const clear = (x: number, y: number): boolean => {
    work.steps += obstacles.length + curves.length;
    const rect = { x, y, w: size.w, h: size.h };
    return (
      holdsWhole(region, rect) &&
      obstacles.every((obstacle) => !overlaps(rect, obstacle)) &&
      curves.every((curve, index) => keptBeside(curve, rect, sides[index]))
    );
  };
  if (clear(anchor.x, anchor.y)) {
    return anchor;
  }
  const xs = nearest(
    anchor.x,
    [
      region.x,
      region.x + region.w - size.w,
      ...obstacles.flatMap((obstacle) => [
        obstacle.x + obstacle.w,
        obstacle.x - size.w,
      ]),
      ...curves.flatMap((curve) => [
        curve.reach.x - curveClearance - size.w,
        curve.reach.x + curve.reach.w + curveClearance,
      ]),
    ],
    region.x,
    region.x + region.w - size.w,
  );
  const ys = nearest(
    anchor.y,
    [
      region.y,
      region.y + region.h - size.h,
      ...obstacles.flatMap((obstacle) => [
        obstacle.y + obstacle.h,
        obstacle.y - size.h,
      ]),
      ...curves.flatMap((curve) => [
        curve.reach.y - curveClearance - size.h,
        curve.reach.y + curve.reach.h + curveClearance,
      ]),
    ],
    region.y,
    region.y + region.h - size.h,
  );
  const spots = sortedBy(
    xs.flatMap((x) => ys.map((y) => ({ x, y }))),
    (one, other) =>
      Math.abs(one.x - anchor.x) +
        Math.abs(one.y - anchor.y) -
        (Math.abs(other.x - anchor.x) + Math.abs(other.y - anchor.y)) ||
      one.y - other.y ||
      one.x - other.x,
  );
  for (const spot of spots) {
    if (work.steps >= work.total) {
      return undefined;
    }
    if (clear(spot.x, spot.y)) {
      return spot;
    }
  }
  const beyond =
    direction === 'right'
      ? {
          x: snappedUp(
            Math.max(anchor.x, ...obstacles.map(({ x, w }) => x + w)),
          ),
          y: anchor.y,
        }
      : {
          x: anchor.x,
          y: snappedUp(
            Math.max(anchor.y, ...obstacles.map(({ y, h }) => y + h)),
          ),
        };
  return clear(beyond.x, beyond.y) ? beyond : undefined;
}

function nearest(
  anchor: number,
  values: readonly number[],
  low: number,
  high: number,
): number[] {
  const kept = [
    ...new Set(
      values
        .map((value) =>
          value >= anchor ? snappedUp(value) : snappedDown(value),
        )
        .filter((value) => value >= low && value <= high),
    ),
  ];
  kept.sort(
    (one, other) =>
      Math.abs(one - anchor) - Math.abs(other - anchor) || one - other,
  );
  return [anchor, ...kept.filter((value) => value !== anchor)].slice(
    0,
    candidateReach,
  );
}

function sideOf(curve: Curve, point: Point): number {
  const along = curve.upright ? point.y : point.x;
  const across = curve.upright ? point.x : point.y;
  return Math.sign(across - curveAt(curve, along)) || 1;
}

function curveAt(curve: Curve, along: number): number {
  const { points, upright } = curve;
  const alongOf = (point: Point): number => (upright ? point.y : point.x);
  const acrossOf = (point: Point): number => (upright ? point.x : point.y);
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const low = Math.min(alongOf(from), alongOf(to));
    const high = Math.max(alongOf(from), alongOf(to));
    if (along >= low && along <= high) {
      const span = alongOf(to) - alongOf(from);
      return span === 0
        ? acrossOf(from)
        : acrossOf(from) +
            ((along - alongOf(from)) / span) * (acrossOf(to) - acrossOf(from));
    }
  }
  const first = points[0];
  const last = points[points.length - 1];
  return Math.abs(along - alongOf(first)) <= Math.abs(along - alongOf(last))
    ? acrossOf(first)
    : acrossOf(last);
}

function keptBeside(curve: Curve, rect: Rect, side: number): boolean {
  const wide = grown(rect, curveClearance);
  const line = extendedCurve(curve);
  for (let index = 1; index < line.length; index += 1) {
    if (segmentMeets(line[index - 1], line[index], wide)) {
      return false;
    }
  }
  return sideOf(curve, centreOf(rect)) === side;
}

function curveMeets(curve: Curve, rect: Rect): boolean {
  const { points } = curve;
  return (
    meets(curve.reach, rect) &&
    points
      .slice(1)
      .some((point, index) => segmentMeets(points[index], point, rect))
  );
}

function extendedCurve(curve: Curve): readonly Point[] {
  const { points, upright } = curve;
  const first = points[0];
  const last = points[points.length - 1];
  const rising = upright ? first.y <= last.y : first.x <= last.x;
  const away = (point: Point, outward: number): Point =>
    upright ? { x: point.x, y: outward } : { x: outward, y: point.y };
  return [
    away(first, rising ? -unbounded : unbounded),
    ...points,
    away(last, rising ? unbounded : -unbounded),
  ];
}

function segmentMeets(from: Point, to: Point, rect: Rect): boolean {
  let low = 0;
  let high = 1;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const tests: readonly (readonly [number, number])[] = [
    [-dx, from.x - rect.x],
    [dx, rect.x + rect.w - from.x],
    [-dy, from.y - rect.y],
    [dy, rect.y + rect.h - from.y],
  ];
  for (const [step, room] of tests) {
    if (step === 0) {
      if (room < 0) {
        return false;
      }
      continue;
    }
    const at = room / step;
    if (step < 0) {
      low = Math.max(low, at);
    } else {
      high = Math.min(high, at);
    }
    if (low > high) {
      return false;
    }
  }
  return true;
}

function heldAsBefore(scene: Scene, work: Work): void {
  for (let pass = 0; pass < holdingPasses; pass += 1) {
    const strays = strayUnits(scene, work);
    if (strays.length === 0) {
      return;
    }
    for (const unit of strays) {
      reverted(scene, unit);
    }
    for (const depth of containerDepths(scene)) {
      for (const level of depth) {
        if (!scene.pieces[level].free) {
          untangled(scene, level, stayingAround(scene, level, work), work);
        }
      }
    }
    untangled(scene, root, [], work);
  }
  reverted(scene, root);
}

function strayUnits(scene: Scene, work: Work): number[] {
  const { pieces } = scene;
  const { rects } = placedRects(scene);
  const moved = pieces.map(
    (piece, index) => !sameRect(rects[index], piece.held),
  );
  const everyOne = pieces.map((_, index) => index);
  const movedOnes = everyOne.filter((index) => moved[index]);
  work.steps += pieces.length;
  if (movedOnes.length === 0) {
    return [];
  }
  const regrouped = pieces.some((piece) => piece.regrouped);
  const above = regrouped
    ? pieces.map((_, index) => new Set(chainOf(pieces, index)))
    : [];
  work.steps += above.reduce((total, { size }) => total + size, 0);
  const units = new Set<number>();
  pieces.forEach((box, index) => {
    if (!box.container) {
      return;
    }
    const others = moved[index] ? everyOne : movedOnes;
    work.steps += others.length;
    for (const other of others) {
      if (
        other !== index &&
        meantToHold(scene, index, other, rects, above) !==
          holdsWhole(rects[index], rects[other])
      ) {
        units.add(unitOf(scene, index));
        units.add(unitOf(scene, other));
      }
    }
    if (moved[index]) {
      const before = fixedWithin(scene.fixed, box.held);
      const after = fixedWithin(scene.fixed, rects[index]);
      work.steps += before.steps + after.steps;
      if (
        before.points.length !== after.points.length ||
        before.points.some((point, at) => after.points[at] !== point)
      ) {
        units.add(unitOf(scene, index));
      }
    }
  });
  return sortedBy([...units], (one, other) => one - other);
}

function meantToHold(
  { pieces }: Scene,
  box: number,
  other: number,
  rects: readonly Rect[],
  above: readonly ReadonlySet<number>[],
): boolean {
  if (pieces[box].regrouped || pieces[other].regrouped) {
    return above[other].has(box);
  }
  return sameRect(pieces[box].held, pieces[other].held)
    ? holdsWhole(rects[box], rects[other])
    : holdsWhole(pieces[box].held, pieces[other].held);
}

function unitOf(scene: Scene, index: number): number {
  const { pieces } = scene;
  let unit = index;
  while (pieces[unit].parent !== root && pieces[pieces[unit].parent].free) {
    unit = pieces[unit].parent;
  }
  return unit;
}

function placedRects(scene: Scene): {
  readonly rects: readonly Rect[];
  readonly shifted: readonly boolean[];
} {
  const { pieces } = scene;
  const rects = pieces.map((piece) => piece.rect);
  const moves = pieces.map(() => false);
  const visit = (index: number, origin: Point | undefined): void => {
    const piece = pieces[index];
    const at =
      origin !== undefined && piece.offset !== undefined
        ? { x: origin.x + piece.offset.x, y: origin.y + piece.offset.y }
        : { x: piece.rect.x, y: piece.rect.y };
    rects[index] = { ...at, w: piece.rect.w, h: piece.rect.h };
    moves[index] = piece.moved || origin !== undefined;
    for (const child of piece.children) {
      visit(child, piece.free && moves[index] ? at : undefined);
    }
  };
  scene.top.forEach((index) => {
    visit(index, undefined);
  });
  return { rects, shifted: moves };
}

function boxesOf(scene: Scene): Map<ElementId, ElementBox> {
  const { rects, shifted: moves } = placedRects(scene);
  return new Map(
    scene.pieces.flatMap((piece, index) =>
      moves[index]
        ? [
            [
              piece.id,
              {
                position: { x: rects[index].x, y: rects[index].y },
                size: { width: rects[index].w, height: rects[index].h },
              },
            ] as const,
          ]
        : [],
    ),
  );
}

function centreOf(rect: Rect): Point {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

function grown(rect: Rect, by: number): Rect {
  return {
    x: rect.x - by,
    y: rect.y - by,
    w: rect.w + by * 2,
    h: rect.h + by * 2,
  };
}

function overlaps(one: Rect, other: Rect): boolean {
  return (
    one.x < other.x + other.w &&
    other.x < one.x + one.w &&
    one.y < other.y + other.h &&
    other.y < one.y + one.h
  );
}

function meets(one: Rect, other: Rect): boolean {
  return (
    one.x <= other.x + other.w &&
    other.x <= one.x + one.w &&
    one.y <= other.y + other.h &&
    other.y <= one.y + one.h
  );
}

function holdsWhole(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.w <= outer.x + outer.w &&
    inner.y + inner.h <= outer.y + outer.h
  );
}

function sameRect(one: Rect, other: Rect): boolean {
  return (
    one.x === other.x &&
    one.y === other.y &&
    one.w === other.w &&
    one.h === other.h
  );
}

function area(rect: Rect): number {
  return rect.w * rect.h;
}

function snapped(value: number): number {
  return Math.round(value / grid) * grid;
}

function snappedUp(value: number): number {
  return Math.ceil(value / grid) * grid;
}

function snappedDown(value: number): number {
  return Math.floor(value / grid) * grid;
}

function sortedBy<Item>(
  items: Item[],
  compare: (one: Item, other: Item) => number,
): Item[] {
  items.sort(compare);
  return items;
}
