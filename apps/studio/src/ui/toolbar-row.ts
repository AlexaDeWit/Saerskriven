import { useCallback, useLayoutEffect, useRef, type RefCallback } from 'react';
import { pressesContextualShortcut } from '../commands/contextual-shortcuts.js';
import { hostPlatform } from '../commands/shortcuts.js';

const buttonsIn = (row: HTMLElement): HTMLButtonElement[] => [
  ...row.querySelectorAll('button'),
];

const activeIn = (row: HTMLElement): HTMLButtonElement[] =>
  buttonsIn(row).filter((button) => !button.disabled);

/**
 * The button a row offers as its one Tab stop: the one last focused in it,
 * else its pressed one, else its first active one. A row with no active
 * button offers none.
 */
function rowTabStop(
  row: HTMLElement,
  lastFocused: Element | null,
): HTMLButtonElement | undefined {
  const active = activeIn(row);
  return (
    active.find((button) => button === lastFocused) ??
    active.find((button) => button.getAttribute('aria-pressed') === 'true') ??
    active.at(0)
  );
}

function offerTabStop(row: HTMLElement, lastFocused: Element | null): void {
  const stop = rowTabStop(row, lastFocused);
  for (const button of buttonsIn(row)) {
    button.tabIndex = button === stop ? 0 : -1;
  }
}

function keyTarget(
  row: HTMLElement,
  from: HTMLButtonElement,
  key: string,
): HTMLButtonElement | undefined {
  const active = activeIn(row);
  const backward =
    getComputedStyle(row).direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
  switch (key) {
    case 'Home':
      return active.at(0);
    case 'End':
      return active.at(-1);
    case 'ArrowLeft':
    case 'ArrowRight': {
      const step = key === backward ? -1 : 1;
      const at = active.indexOf(from) + step;
      return active.at(Math.min(Math.max(at, 0), active.length - 1));
    }
    default:
      return undefined;
  }
}

/**
 * Makes a row of buttons one Tab stop, with Left and Right moving focus
 * between its active buttons and Home and End reaching its ends. An arrow
 * key in the row goes no further than the row. When the button that holds
 * focus goes inactive, `onFocusLost` puts focus somewhere else, so no
 * inactive button keeps it. Returns the ref for the row's element.
 *
 * Radix Toolbar is not used here: its roving focus maps PageUp and PageDown
 * to the first and last item and prevents their default, which would swallow
 * Next and Previous diagram, and it does not enter a row on its pressed
 * button.
 */
export function useToolbarRow(
  onFocusLost: () => void,
): RefCallback<HTMLElement> {
  const row = useRef<HTMLElement | null>(null);
  const lastFocused = useRef<Element | null>(null);
  const holding = useRef<HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    const element = row.current;
    if (element === null) {
      return;
    }
    const held = holding.current;
    if (held?.disabled === true) {
      holding.current = null;
      const focused = document.activeElement;
      if (focused === held || focused === null || focused === document.body) {
        onFocusLost();
      }
    }
    offerTabStop(element, lastFocused.current);
  });

  return useCallback((element: HTMLElement | null) => {
    row.current = element;
    if (element === null) {
      return undefined;
    }
    const focusIn = ({ target }: FocusEvent): void => {
      if (target instanceof HTMLButtonElement) {
        lastFocused.current = target;
        holding.current = target;
        offerTabStop(element, target);
      }
    };
    const focusOut = ({ target }: FocusEvent): void => {
      if (target === holding.current && holding.current?.disabled === false) {
        holding.current = null;
      }
    };
    const keyDown = (event: KeyboardEvent): void => {
      if (
        !(event.target instanceof HTMLButtonElement) ||
        !(
          pressesContextualShortcut('move-in-toolbar', event, hostPlatform) ||
          pressesContextualShortcut('toolbar-ends', event, hostPlatform)
        )
      ) {
        return;
      }
      const target = keyTarget(element, event.target, event.key);
      if (target === undefined) {
        return;
      }
      event.preventDefault();
      target.focus();
    };
    element.addEventListener('focusin', focusIn);
    element.addEventListener('focusout', focusOut);
    element.addEventListener('keydown', keyDown);
    return () => {
      element.removeEventListener('focusin', focusIn);
      element.removeEventListener('focusout', focusOut);
      element.removeEventListener('keydown', keyDown);
      row.current = null;
    };
  }, []);
}
