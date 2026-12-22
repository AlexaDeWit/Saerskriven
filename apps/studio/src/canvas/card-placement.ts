import type { Box } from '@saerskriven/canvas';
import type { CanvasExtent } from './viewport.js';

const besideGap = 16;

const edgeGap = 8;

/**
 * Where a card of `size` stands beside `box`, in the canvas's own pixels:
 * right of it, level with its top, or else left of it, under it or over it,
 * the first of them that `room` has the space for. Where none has, it stands
 * at the right edge, over what it is beside. It is never past either side.
 */
export function besideBox(
  box: Box,
  size: CanvasExtent,
  room: CanvasExtent,
): { readonly left: number; readonly top: number } {
  const rightmost = Math.max(room.width - size.width - edgeGap, edgeGap);
  const within = (left: number): number =>
    Math.min(Math.max(left, edgeGap), rightmost);
  const right = box.maxX + besideGap;
  const left = box.minX - besideGap - size.width;
  const under = box.maxY + besideGap;
  const over = box.minY - besideGap - size.height;
  if (right <= rightmost) {
    return { left: within(right), top: box.minY };
  }
  if (left >= edgeGap) {
    return { left: Math.min(left, rightmost), top: box.minY };
  }
  if (under + size.height + edgeGap <= room.height) {
    return { left: within(box.minX), top: under };
  }
  return over >= edgeGap
    ? { left: within(box.minX), top: over }
    : { left: rightmost, top: box.minY };
}
