import type { ElementId, Point } from '@saerskriven/model';
import {
  boxesOverlap,
  boxOfPoints,
  segmentsOfPolyline,
  type Box,
} from './geometry.js';

/** A box, and the element it is drawn for. */
export type IndexedBox = Box & { readonly id: ElementId };

/** Boxes held by the cells of a grid over them, for finding those in an area. */
export type BoxIndex<Kept extends IndexedBox = IndexedBox> = {
  readonly boxes: readonly Kept[];
  readonly bounds: Box;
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

/**
 * An index of `boxes`. Its cells are as many as the boxes, or fewer where
 * large boxes would each be held by many.
 */
export function boxIndexOf<Kept extends IndexedBox>(
  boxes: readonly Kept[],
): BoxIndex<Kept> {
  const bounds = boxOfPoints(
    boxes.flatMap(({ minX, minY, maxX, maxY }) => [
      { x: minX, y: minY },
      { x: maxX, y: maxY },
    ]),
  ) ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const { minX: left, minY: top } = bounds;
  const width = Math.max(bounds.maxX - left, 1);
  const height = Math.max(bounds.maxY - top, 1);
  const count = Math.max(boxes.length, 1);
  let columns = Math.min(
    Math.max(Math.round(Math.sqrt((count * width) / height)), 1),
    count,
  );
  let rows = Math.min(Math.max(Math.round(count / columns), 1), count);
  for (;;) {
    let total = 0;
    let across = 0;
    let down = 0;
    for (const box of boxes) {
      const spanned =
        cellOf(box.maxX, left, width / columns, columns) -
        cellOf(box.minX, left, width / columns, columns) +
        1;
      const stacked =
        cellOf(box.maxY, top, height / rows, rows) -
        cellOf(box.minY, top, height / rows, rows) +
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
  const ranges = boxes.map((box) => [
    cellOf(box.minX, left, cellWidth, columns),
    cellOf(box.maxX, left, cellWidth, columns),
    cellOf(box.minY, top, cellHeight, rows),
    cellOf(box.maxY, top, cellHeight, rows),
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
    boxes,
    bounds,
    cellWidth,
    cellHeight,
    columns,
    rows,
    starts,
    members,
    seen: new Uint32Array(boxes.length),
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

/** The boxes that share any area, an edge or a corner with `area`. */
export function nearby<Kept extends IndexedBox>(
  index: BoxIndex<Kept>,
  area: Box,
): Kept[] {
  const found: Kept[] = [];
  if (!boxesOverlap(index.bounds, area)) {
    return found;
  }
  index.visit += 1;
  const { columns, rows, cellWidth, cellHeight, bounds } = index;
  const toColumn = cellOf(area.maxX, bounds.minX, cellWidth, columns);
  const toRow = cellOf(area.maxY, bounds.minY, cellHeight, rows);
  for (
    let row = cellOf(area.minY, bounds.minY, cellHeight, rows);
    row <= toRow;
    row += 1
  ) {
    for (
      let column = cellOf(area.minX, bounds.minX, cellWidth, columns);
      column <= toColumn;
      column += 1
    ) {
      collect(index, row * columns + column, area, found);
    }
  }
  return found;
}

function collect<Kept extends IndexedBox>(
  index: BoxIndex<Kept>,
  cell: number,
  area: Box,
  found: Kept[],
): void {
  for (let at = index.starts[cell]; at < index.starts[cell + 1]; at += 1) {
    const member = index.members[at];
    if (index.seen[member] === index.visit) {
      continue;
    }
    index.seen[member] = index.visit;
    const box = index.boxes[member];
    if (boxesOverlap(box, area)) {
      found.push(box);
    }
  }
}

/**
 * Hands `take` the boxes near a strip in groups, from `from` to `to` along x
 * where `across`, else along y, and from `low` to `high` on the other axis,
 * until it answers true. Each group holds the boxes first met in the next
 * band of cells.
 */
export function nearestFirst<Kept extends IndexedBox>(
  index: BoxIndex<Kept>,
  across: boolean,
  from: number,
  to: number,
  low: number,
  high: number,
  take: (band: Kept[]) => boolean,
): void {
  const strip = across
    ? { minX: from, minY: low, maxX: to, maxY: high }
    : { minX: low, minY: from, maxX: high, maxY: to };
  if (!boxesOverlap(index.bounds, strip)) {
    return;
  }
  index.visit += 1;
  const { columns, rows, cellWidth, cellHeight } = index;
  const { minX: left, minY: top } = index.bounds;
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
      collect(
        index,
        across ? cross * columns + band : band * columns + cross,
        strip,
        found,
      );
    }
    if (found.length > 0 && take(found)) {
      return;
    }
  }
}

/**
 * The elements whose boxes the line through `points`, horizontal and vertical
 * runs alone, passes inside. The count stops growing past `enough`, once the
 * run that reaches it is looked at.
 */
export function boxesCrossed(
  points: readonly Point[],
  index: BoxIndex,
  enough = Number.POSITIVE_INFINITY,
): Set<ElementId> {
  const through = new Set<ElementId>();
  for (const { from, to } of segmentsOfPolyline(points)) {
    if (through.size >= enough) {
      break;
    }
    const run = {
      minX: Math.min(from.x, to.x),
      minY: Math.min(from.y, to.y),
      maxX: Math.max(from.x, to.x),
      maxY: Math.max(from.y, to.y),
    };
    for (const box of nearby(index, run)) {
      if (
        run.minX < box.maxX &&
        run.maxX > box.minX &&
        run.minY < box.maxY &&
        run.maxY > box.minY
      ) {
        through.add(box.id);
      }
    }
  }
  return through;
}
