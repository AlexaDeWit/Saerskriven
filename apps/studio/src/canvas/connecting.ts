import type { GestureInput } from '@saerskriven/canvas';
import type { ElementId } from '@saerskriven/model';
import { leaveThreatRegister } from '../panel/threat-register-state.js';
import { selectedElement } from '../store/selectors.js';
import { modelStore } from '../store/store.js';
import { externalStore } from '../ui/external-store.js';
import { resetAnnouncements } from './announcements.js';
import { connectElements } from './edits.js';
import { flowEnds } from './elements.js';
import { currentLayout } from './layout.js';

/** Whether the target chooser is open, the element the flow in progress runs from, and the one its list is on. */
export type Connecting = {
  readonly open: boolean;
  readonly from: ElementId | undefined;
  readonly towards: ElementId | undefined;
};

const atRest: Connecting = {
  open: false,
  from: undefined,
  towards: undefined,
};

let current = atRest;

const connectingStore = externalStore(currentConnecting);

/** Opens the target chooser on the one selected element, where a flow can run from it. It closes the threat register, which would cover it. */
export function startFlow(): void {
  const state = modelStore.getState();
  const selection = selectedElement(state);
  const ends = flowEnds(currentLayout(state));
  if (selection === undefined || !ends.some((node) => node.id === selection)) {
    return;
  }
  leaveThreatRegister();
  moveTo({ open: true, from: selection, towards: undefined });
}

/** Closes the chooser, which ends the flow in progress. */
export function endFlow(): void {
  moveTo(atRest);
}

/** Says which target the chooser's list is on, for the canvas to draw the flow to it. */
export function headTowards(target: ElementId | undefined): void {
  if (current.open && target !== current.towards) {
    current = { ...current, towards: target };
    connectingStore.notify();
  }
}

/** Draws the flow to a target chosen with `input`, and answers whether there was a flow in progress. */
export function commitFlowTarget(
  target: ElementId,
  input: GestureInput,
  from: ElementId | undefined = current.from,
): boolean {
  if (from === undefined) {
    return false;
  }
  moveTo(atRest);
  connectElements(from, target, input);
  return true;
}

/** Forgets a flow in progress, which is how a spec starts from rest. */
export function resetConnecting(): void {
  moveTo(atRest);
}

/** What the chooser is showing. */
export function currentConnecting(): Connecting {
  return current;
}

/** Subscribes a component to {@link startFlow} and its two endings. */
export function useConnecting(): Connecting {
  return connectingStore.use();
}

function moveTo(next: Connecting): void {
  if (next.open === current.open && next.from === current.from) {
    return;
  }
  current = next;
  resetAnnouncements();
  connectingStore.notify();
}
