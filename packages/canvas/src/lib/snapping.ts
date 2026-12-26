import { gridSpacing } from './tokens.js';

/** The point of the studio's grid nearest a coordinate. */
export function snapped(value: number): number {
  return Math.round(value / gridSpacing) * gridSpacing;
}

/** The first point of the studio's grid at or after a coordinate. */
export function snappedUp(value: number): number {
  return Math.ceil(value / gridSpacing) * gridSpacing;
}

/** The last point of the studio's grid at or before a coordinate. */
export function snappedDown(value: number): number {
  return Math.floor(value / gridSpacing) * gridSpacing;
}
