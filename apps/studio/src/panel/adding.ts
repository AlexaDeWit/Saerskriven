import type { KeyboardEvent } from 'react';

/**
 * A group whose adding is asked for elsewhere: whether its field to add with
 * is open, what closes it, and where focus goes once the group has nothing
 * left to hold it.
 */
export type Adding = {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly home: () => void;
};

/**
 * What the box of a field opened in place carries: its presses are its own
 * rather than the page's or the pane's, and Escape puts it away.
 */
export const ownKeys = (onClose: () => void) => ({
  'data-own-keys': '',
  onKeyDown: (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  },
  role: 'presentation',
});
