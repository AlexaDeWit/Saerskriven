import type { DiagramId, Model } from '@saerskriven/model';
import { useReactFlow, useViewportStore } from '@xyflow/react';
import { useEffect, useMemo, useRef } from 'react';
import type { ViewCommands } from '../commands/surface.js';
import { activeDiagramId, modelAsOpened } from '../store/selectors.js';
import { modelStore, useModelStore } from '../store/store.js';
import { prefersCoarsePointer } from './coarse-pointer.js';
import { currentLayout, fitSelectionViewport } from './layout.js';
import { fitArea, fitViewport, uncovered, type PaneCover } from './viewport.js';

/**
 * View commands fit the area clear of the measured pane cover and below the
 * chrome card's measured bottom edge.
 */
export function useViewCommands(
  cover: PaneCover = uncovered,
  cardBottom = 0,
): ViewCommands {
  const flow = useReactFlow();
  const fit = useCanvasFit(cover, cardBottom);
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);

  return useMemo(
    () => ({
      centre: () => {
        const area = fitArea({ width, height }, cover, cardBottom);
        const viewport = flow.getViewport();
        return {
          x: (area.left + area.width / 2 - viewport.x) / viewport.zoom,
          y: (area.top + area.height / 2 - viewport.y) / viewport.zoom,
        };
      },
      resetZoom: () => {
        void flow.zoomTo(1);
      },
      fitSelection: () => {
        const state = modelStore.getState();
        const viewport = fitSelectionViewport(
          currentLayout(state),
          state.selection,
          fitArea({ width, height }, cover, cardBottom),
          prefersCoarsePointer(),
        );
        if (viewport !== undefined) {
          void flow.setViewport(viewport);
        }
      },
      zoomIn: () => {
        void flow.zoomIn();
      },
      zoomOut: () => {
        void flow.zoomOut();
      },
      fitToView: () => {
        fit?.();
      },
    }),
    [fit, flow, width, height, cover, cardBottom],
  );
}

/**
 * Fits each newly opened model once, and each diagram switched to, below the
 * chrome card's bottom edge. It reserves the card alone, never a pane.
 */
export function FitOnOpen({
  cardBottom = 0,
}: { readonly cardBottom?: number } = {}) {
  const fit = useCanvasFit(uncovered, cardBottom);
  const opened = useModelStore(modelAsOpened);
  const diagram = useModelStore(activeDiagramId);
  const fitted = useRef<{
    readonly model: Model | undefined;
    readonly diagram: DiagramId | undefined;
  }>({ model: undefined, diagram: undefined });

  useEffect(() => {
    const newlyOpened = opened !== undefined && opened !== fitted.current.model;
    const switched = diagram !== fitted.current.diagram;
    if (fit === undefined || (!newlyOpened && !switched)) {
      return;
    }
    fitted.current = { model: opened ?? fitted.current.model, diagram };
    fit();
  }, [fit, opened, diagram]);

  return null;
}

function useCanvasFit(
  cover: PaneCover,
  cardBottom: number,
): (() => void) | undefined {
  const flow = useReactFlow();
  const bounds = useModelStore((state) => currentLayout(state).bounds);
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);

  return useMemo(() => {
    const viewport = fitViewport(
      bounds,
      fitArea({ width, height }, cover, cardBottom),
    );
    return viewport === undefined
      ? undefined
      : () => {
          void flow.setViewport(viewport);
        };
  }, [bounds, flow, height, width, cover, cardBottom]);
}
