import { autoExtent, type Point } from '@saerskriven/model';
import { crosses, overlap, type Box } from './canvas-geometry.js';

const step = 20;

const reach = 50;

const roomForFlow = 80;

const clearance = 40;

const slanted = 80;

/**
 * The offsets a new box is tried at from the middle of the one it goes beside,
 * nearest first, one in line with it before one as near on a slant, since a
 * flow between the two then runs straight.
 */
const offsets: readonly Point[] = (() => {
  const steps = Array.from(
    { length: reach * 2 + 1 },
    (_, at) => (at - reach) * step,
  );
  const all = steps.flatMap((x) => steps.map((y) => ({ x, y })));
  all.sort((one, other) => cost(one) - cost(other));
  return all;
})();

function cost({ x, y }: Point): number {
  return Math.abs(x) + Math.abs(y) + (x === 0 || y === 0 ? 0 : slanted);
}

/**
 * The nearest clear place for a new box beside `target`: far enough from it
 * for a flow and its label, clear of every box of `others`, and off every line
 * of `lines`, the drawn flows and curves. Undefined where nothing near it is
 * clear.
 */
export function placeBeside(
  target: Box,
  others: readonly Box[],
  lines: readonly (readonly Point[])[],
): Box | undefined {
  const taken = [
    grown(target, roomForFlow),
    ...others.map((box) => grown(box, clearance)),
  ];
  const x = target.position.x + (target.size.width - autoExtent.width) / 2;
  const y = target.position.y + (target.size.height - autoExtent.height) / 2;
  const at = (offset: Point): Box => ({
    position: { x: x + offset.x, y: y + offset.y },
    size: autoExtent,
  });
  const clear = offsets.find((offset) => {
    const box = at(offset);
    return (
      !taken.some((other) => overlap(other, box)) &&
      !lines.some((line) => crosses(line, grown(box, clearance / 2)))
    );
  });
  return clear === undefined ? undefined : at(clear);
}

function grown({ position, size }: Box, by: number): Box {
  return {
    position: { x: position.x - by, y: position.y - by },
    size: { width: size.width + by * 2, height: size.height + by * 2 },
  };
}
