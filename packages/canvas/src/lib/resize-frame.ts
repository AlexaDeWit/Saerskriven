import type { ReactFlowState } from '@xyflow/react';
import { createContext } from 'react';
import { resizeFrame } from './tokens.js';

/**
 * Whether the primary pointer is coarse, which the mounting canvas reads from
 * the same `(pointer: coarse)` query that picks the token sheet's
 * `--saer-resize-frame`, so the resize controls and the badge stepping out
 * past them measure one frame. A fine pointer until it says otherwise.
 */
export const CoarsePointer = createContext(false);

/** The zoom and the pointer a selected element's resize frame is drawn for. */
export type FrameView = {
  readonly zoom: number;
  readonly coarse: boolean;
};

/** Full zoom on a fine pointer, where a layout drawn without a view stands. */
export const fullZoomFine: FrameView = { zoom: 1, coarse: false };

/**
 * How much React Flow scales a resize handle at `zoom`: one at full zoom and
 * above, and the zoom's inverse below it, so the handle keeps its size on
 * screen when zoomed out. The resize frame scales the same way.
 */
export function zoomedOutScale(zoom: number): number {
  return Math.max(1 / zoom, 1);
}

/**
 * {@link zoomedOutScale} at the viewport's zoom, as `useStore` reads it from
 * React Flow's store. It stays one at full zoom and above, so a component
 * that selects it renders again only while zooming below full zoom.
 */
export function viewportScale(state: ReactFlowState): number {
  return zoomedOutScale(state.transform[2]);
}

/**
 * {@link resizeFrameReach} for a frame drawn at `scale`, the view's
 * {@link zoomedOutScale}, on a coarse pointer or a fine one.
 */
export function frameReachAt(scale: number, coarse: boolean): number {
  return (coarse ? resizeFrame.coarse : resizeFrame.fine) * scale;
}

/**
 * How far the frame of resize targets reaches past a selected element in a
 * view, in the diagram's own units: {@link resizeFrame}'s thickness for the
 * view's pointer, kept on screen when zoomed out.
 */
export function resizeFrameReach({ zoom, coarse }: FrameView): number {
  return frameReachAt(zoomedOutScale(zoom), coarse);
}
