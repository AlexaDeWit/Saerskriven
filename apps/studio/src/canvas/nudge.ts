import {
  gridSpacing,
  keyboardResizeStep,
  snapped,
  type CanvasLayout,
} from '@saerskriven/canvas';
import type { ElementId, Point } from '@saerskriven/model';
import { keyboardOwner } from '../commands/binding.js';
import { Action } from '../store/actions.js';
import { activeDiagramId } from '../store/selectors.js';
import { changedModel, modelStore } from '../store/store.js';
import { nudgedPoint } from './handle-drag.js';
import { currentSnap } from './snap.js';
import { gestureDecimals } from './stored-decimals.js';
import { currentTool } from './tools.js';

/**
 * Moves the selection by an arrow key pressed while the canvas itself or a
 * flow of the selection has focus, in the steps an arrow key on a selected
 * element moves it. React Flow moves the selection for a key on an element
 * alone. Answers whether the key moved anything.
 */
export function nudgedSelection(
  event: Pick<
    KeyboardEvent,
    'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'target'
  >,
  canvas: HTMLElement | null,
  layout: CanvasLayout,
  selection: readonly ElementId[],
): boolean {
  const { target } = event;
  const diagramId = activeDiagramId(modelStore.getState());
  const first = layout.nodes.find(({ id }) => selection.includes(id));
  if (
    !(target instanceof Element) ||
    (target !== canvas && !onFlowOf(selection, target)) ||
    keyboardOwner(target) !== 'page' ||
    currentTool().active !== 'select' ||
    diagramId === undefined ||
    first === undefined
  ) {
    return false;
  }
  const step = nudgedPoint(
    { x: 0, y: 0 },
    event,
    'move-selection',
    'move-selection-far',
  );
  return (
    step !== undefined &&
    changedModel(
      Action.MoveElements({
        diagramId,
        elementIds: selection,
        offset: currentSnap() ? gridStep(first.position, step) : step,
        decimals: gestureDecimals.keyboard,
      }),
    )
  );
}

function onFlowOf(selection: readonly ElementId[], target: Element): boolean {
  const flow = target.closest('.react-flow__edge')?.getAttribute('data-id');
  return selection.some((id) => id === flow);
}

function gridStep(from: Point, step: Point): Point {
  return { x: gridMove(from.x, step.x), y: gridMove(from.y, step.y) };
}

function gridMove(at: number, by: number): number {
  return by === 0
    ? 0
    : snapped(at + (by * gridSpacing) / keyboardResizeStep) - at;
}
