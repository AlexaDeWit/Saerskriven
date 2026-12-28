import { focusCanvas } from './edits.js';

/**
 * Runs `step`, and once the page has drawn what it changed, focuses the canvas
 * if the control that held focus went with it. Without that the browser hands
 * focus to the page, and the next Tab starts over at the top.
 */
export function keepingFocus(step: () => void): void {
  const held = document.activeElement;
  step();
  if (held === null || held === document.body) {
    return;
  }
  requestAnimationFrame(() => {
    if (!held.isConnected && document.activeElement === document.body) {
      focusCanvas();
    }
  });
}
