import type { Box } from '@saerskriven/canvas';
import type { CanvasExtent } from './viewport.js';

const besideGap = 16;

const edgeGap = 8;

/** The part of the canvas a card may stand in: its full width, and between two heights. */
export type CardRoom = {
  readonly width: number;
  readonly top: number;
  readonly bottom: number;
};

/**
 * Where a card of `size` stands beside `box`, in the canvas's own pixels:
 * right of it, level with its top, or else left of it, under it or over it,
 * the first of them that `room` has the space for. Where none has, it stands
 * at the right edge, over what it is beside. It never leaves the room, bar a
 * card larger than the room, which keeps its top left corner in it.
 */
export function besideBox(
  box: Box,
  size: CanvasExtent,
  room: CardRoom,
): { readonly left: number; readonly top: number } {
  const rightmost = Math.max(room.width - size.width - edgeGap, edgeGap);
  const lowest = Math.max(room.bottom - size.height, room.top);
  const across = (left: number): number =>
    Math.min(Math.max(left, edgeGap), rightmost);
  const down = (top: number): number =>
    Math.min(Math.max(top, room.top), lowest);
  const right = box.maxX + besideGap;
  const left = box.minX - besideGap - size.width;
  const under = box.maxY + besideGap;
  const over = box.minY - besideGap - size.height;
  if (right <= rightmost) {
    return { left: across(right), top: down(box.minY) };
  }
  if (left >= edgeGap) {
    return { left: across(left), top: down(box.minY) };
  }
  if (under <= lowest) {
    return { left: across(box.minX), top: down(under) };
  }
  return over >= room.top
    ? { left: across(box.minX), top: down(over) }
    : { left: rightmost, top: down(box.minY) };
}
