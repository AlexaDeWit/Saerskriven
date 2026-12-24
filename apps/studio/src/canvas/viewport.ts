import type { CanvasBounds } from '@saerskriven/canvas';
import type { Viewport } from '@xyflow/react';
import { useCallback, useState } from 'react';

/** How much of the page the canvas has, in its own pixels. */
export type CanvasExtent = {
  readonly width: number;
  readonly height: number;
};

/**
 * The part of the canvas a fit draws a diagram in, in the canvas's own pixels,
 * with what is kept clear at each edge already taken off.
 */
export type FitArea = CanvasExtent & {
  readonly left: number;
  readonly top: number;
};

/**
 * The chrome card's bottom edge before the card has been measured: past any
 * canvas, so no fit has room until the measurement arrives and none is made
 * against a height the card does not have.
 */
export const unmeasuredCardBottom = Number.POSITIVE_INFINITY;

/**
 * What a pane takes of the canvas, in its pixels: `side` from the right edge
 * for a pane standing beside the drawing, and `foot` from the bottom edge for
 * the bar a pane folds into on a phone.
 */
export type PaneCover = {
  readonly side: number;
  readonly foot: number;
};

/** No pane over the canvas. */
export const uncovered: PaneCover = { side: 0, foot: 0 };

/** The measured pane cover, which stays the same object while a new measure agrees with it. */
export function usePaneCover(): readonly [
  PaneCover,
  (cover: PaneCover) => void,
] {
  const [cover, setCover] = useState(uncovered);
  const measured = useCallback((next: PaneCover) => {
    setCover((previous) =>
      previous.side === next.side && previous.foot === next.foot
        ? previous
        : next,
    );
  }, []);
  return [cover, measured];
}

const canvasPadding = 64;

const narrowPadding = 24;

const narrowCanvas = 640;

/**
 * What a fit keeps clear under the chrome card, where the other three edges
 * keep a padding: room for a badge stepped out above a selected element at
 * full zoom and for the touch resize handles. A notice hanging under the card
 * can overlap a top element.
 */
export const cardGap = 32;

/** Zoom bounds shared with React Flow. */
export const zoomLimits = { minimum: 0.1, maximum: 2 } as const;

/** The canvas area left of the measured pane coverage. */
export function clearOfPanel(
  extent: CanvasExtent,
  panelCover: number,
): CanvasExtent {
  return {
    width: Math.max(extent.width - panelCover, 0),
    height: extent.height,
  };
}

/**
 * The area a fit draws in: left of the pane `cover` measured beside it, above
 * the bar it measured at the foot, the padding clear of each edge, and
 * {@link cardGap} under the chrome card, whose bottom edge `cardBottom` gives
 * in the canvas's own pixels. A canvas no wider than a phone keeps less at its
 * sides, still enough to reach the resize handles there. A measured card and
 * bar that leave no height between them are left out, so the fit takes the
 * whole canvas. An unmeasured card leaves an area of no height.
 */
export function fitArea(
  extent: CanvasExtent,
  cover: PaneCover,
  cardBottom: number,
): FitArea {
  const clear = clearOfPanel(extent, cover.side);
  const left = extent.width <= narrowCanvas ? narrowPadding : canvasPadding;
  const whole = {
    left,
    top: canvasPadding,
    width: Math.max(clear.width - left * 2, 0),
    height: Math.max(clear.height - canvasPadding * 2, 0),
  };
  const top = Math.max(cardBottom + cardGap, canvasPadding);
  const foot = Math.max(
    cover.foot === 0 ? 0 : cover.foot + narrowPadding,
    canvasPadding,
  );
  const height = clear.height - foot - top;
  return height <= 0 && cardBottom !== unmeasuredCardBottom
    ? whole
    : { ...whole, top, height: Math.max(height, 0) };
}

/**
 * Centres the diagram in `area`, within the zoom bounds. Returns nothing when
 * either has no area.
 */
export function fitViewport(
  bounds: CanvasBounds,
  area: FitArea,
): Viewport | undefined {
  if (
    area.width <= 0 ||
    area.height <= 0 ||
    bounds.width <= 0 ||
    bounds.height <= 0
  ) {
    return undefined;
  }
  const zoom = held(
    Math.min(area.width / bounds.width, area.height / bounds.height),
  );
  return {
    x: area.left + area.width / 2 - (bounds.x + bounds.width / 2) * zoom,
    y: area.top + area.height / 2 - (bounds.y + bounds.height / 2) * zoom,
    zoom,
  };
}

function held(zoom: number): number {
  return Math.min(Math.max(zoom, zoomLimits.minimum), zoomLimits.maximum);
}
