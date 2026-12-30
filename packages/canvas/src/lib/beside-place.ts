import { autoExtent, type Point } from '@saerskriven/model';
import { keptClear } from './element-placement.js';
import { boxesShareArea, lineEntersBox, type Box } from './geometry.js';
import { centreOf, nodeBox, type NodeBox } from './handles.js';
import { snapped } from './snapping.js';
import { gridSpacing } from './tokens.js';

const steps = 50;

const roomForFlow = 80;

const slanted = 4;

/**
 * The steps a new box is tried at from the middle of the one it goes beside,
 * nearest first, one in line with it before one as near on a slant, since a
 * flow between the two then runs straight.
 */
const offsets: readonly Point[] = (() => {
  const each = Array.from({ length: steps * 2 + 1 }, (_, at) => at - steps);
  const all = each.flatMap((x) => each.map((y) => ({ x, y })));
  all.sort((one, other) => cost(one) - cost(other));
  return all;
})();

function cost({ x, y }: Point): number {
  return Math.abs(x) + Math.abs(y) + (x === 0 || y === 0 ? 0 : slanted);
}

/**
 * The nearest clear place for a new box beside `target`: far enough from it
 * for a flow and its label, with the room {@link placeElements} keeps to every
 * box of `others`, and off every line of `lines`, the drawn flows and curves.
 * It is on the studio's grid, but for an axis the two are in line on, where
 * their middles meet so that a flow between them runs straight. It looks as
 * far as past the edge of every box that stands around `target`, in longer
 * steps the further that is. Undefined where nothing it tries is clear.
 */
export function placeBeside(
  target: NodeBox,
  others: readonly NodeBox[],
  lines: readonly (readonly Point[])[],
): NodeBox | undefined {
  const around = nodeBox(target);
  const taken = [
    grown(around, roomForFlow),
    ...others.map((box) => grown(nodeBox(box), keptClear)),
  ];
  const middle = centreOf(target);
  const x = middle.x - autoExtent.width / 2;
  const y = middle.y - autoExtent.height / 2;
  const span = Math.max(
    ...taken
      .filter((box) => boxesShareArea(box, around))
      .flatMap((box) => [
        x - box.minX,
        y - box.minY,
        box.maxX - x,
        box.maxY - y,
      ]),
  );
  const stride =
    gridSpacing *
    Math.ceil((span + autoExtent.width) / (gridSpacing * steps * 0.8));
  const at = (offset: Point): NodeBox => ({
    position: {
      x: offset.x === 0 ? x : snapped(x + offset.x * stride),
      y: offset.y === 0 ? y : snapped(y + offset.y * stride),
    },
    size: autoExtent,
  });
  const clear = offsets.find((offset) => {
    const box = nodeBox(at(offset));
    return (
      !taken.some((other) => boxesShareArea(other, box)) &&
      !lines.some((line) => lineEntersBox(line, grown(box, keptClear / 2)))
    );
  });
  return clear === undefined ? undefined : at(clear);
}

function grown(box: Box, by: number): Box {
  return {
    minX: box.minX - by,
    minY: box.minY - by,
    maxX: box.maxX + by,
    maxY: box.maxY + by,
  };
}
