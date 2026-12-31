import { useEffect, useRef, type FocusEvent, type RefObject } from 'react';
import { marked, markedWithin } from './marked.js';

/**
 * Sends focus `home` where the row of `group` that held it has gone, by an
 * undo or an edit made elsewhere, and nothing else in the group took it. Rows
 * are told apart by the marker `rows` names, or are the group whole where it
 * is left out. The handlers go on the element holding the rows. A group moving
 * focus itself calls this after the effect that does. What a blur commits is
 * drawn before focus arrives, so the row it is on its way to counts as holding
 * it.
 */
export function useFocusHome(
  group: RefObject<HTMLElement | null>,
  home: () => void,
  rows?: keyof typeof marked,
): {
  readonly onBlur: (event: FocusEvent<HTMLElement>) => void;
  readonly onFocus: () => void;
} {
  const focused = useRef<string | undefined>(undefined);

  useEffect(() => {
    const row = focused.current;
    if (row === undefined) {
      return;
    }
    const held =
      rows === undefined
        ? group.current
        : markedWithin(group.current, rows, row);
    if (!held && !(group.current?.contains(document.activeElement) ?? false)) {
      focused.current = undefined;
      home();
    }
  });

  const rowOf = (on: Element | null): string | undefined => {
    if (on === null) {
      return undefined;
    }
    return rows === undefined
      ? ''
      : on.closest<HTMLElement>(marked[rows])?.dataset[rows];
  };
  return {
    onBlur: ({ target, currentTarget, relatedTarget }) => {
      if (target.isConnected) {
        focused.current = currentTarget.contains(relatedTarget)
          ? rowOf(relatedTarget)
          : undefined;
      }
    },
    onFocus: () => {
      focused.current = rowOf(document.activeElement);
    },
  };
}
