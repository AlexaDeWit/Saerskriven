import { ChevronDownIcon, ChevronUpIcon } from '@radix-ui/react-icons';
import type { KeyboardEvent, ReactNode, UIEvent } from 'react';
import { Select } from 'radix-ui';

import styles from './capped-list.module.css';

type CappedListProps = {
  readonly contentClassName: string;
  readonly viewportClassName: string;
  readonly collisionBoundary?: Element[];
  readonly children: ReactNode;
};

/**
 * The overlay of a Radix select. Its viewport is no taller than 24rem or the
 * room Radix leaves in the window, and a cue marks each edge the options run
 * on past. A caller that passes `collisionBoundary` (the panel field passes
 * the pane's scroll box) is limited to that box instead of the window. The
 * callers style the box and the rows. Render it as a child of a
 * `Select.Root`, which supplies the select's state and portals the overlay.
 * It cancels the default of an Enter keydown, so the key press ends with the
 * choice: Radix commits as the key goes down, and the keypress that follows
 * would go to whatever control the choice moved focus to. Radix scrolls the
 * row holding the keyboard cursor back into view when a cue appears, which
 * happens on the first scroll off either end. A swipe or a wheel turn that
 * leaves that row out of view would be undone at once, so the row gives
 * the cursor back to the list then, as a row the pointer leaves does.
 * A keyboard move keeps its row in view and is unaffected.
 */
export function CappedList({
  contentClassName,
  viewportClassName,
  collisionBoundary,
  children,
}: CappedListProps) {
  return (
    <Select.Content
      className={`${styles.frame} ${contentClassName}`}
      collisionBoundary={collisionBoundary}
      onKeyDown={endPressWithChoice}
      position="popper"
    >
      <Select.ScrollUpButton
        className={`${styles.cue} ${styles.earlier}`}
        data-scroll-cue="earlier"
      >
        <ChevronUpIcon aria-hidden="true" />
      </Select.ScrollUpButton>
      <Select.Viewport
        className={`${styles.viewport} ${viewportClassName}`}
        onScroll={releaseRowScrolledAway}
      >
        {children}
      </Select.Viewport>
      <Select.ScrollDownButton
        className={`${styles.cue} ${styles.later}`}
        data-scroll-cue="later"
      >
        <ChevronDownIcon aria-hidden="true" />
      </Select.ScrollDownButton>
    </Select.Content>
  );
}

const scrolledTo = new WeakMap<Element, number>();

function releaseRowScrolledAway(event: UIEvent<HTMLDivElement>): void {
  const viewport = event.currentTarget;
  const was = scrolledTo.get(viewport) ?? 0;
  const now = viewport.scrollTop;
  scrolledTo.set(viewport, now);
  const furthest = viewport.scrollHeight - viewport.clientHeight;
  const cueAppears =
    (was <= 0 && now > 0) ||
    (Math.ceil(was) >= furthest && Math.ceil(now) < furthest);
  const row = document.activeElement;
  if (
    !cueAppears ||
    !(row instanceof HTMLElement) ||
    row.getAttribute('role') !== 'option' ||
    !viewport.contains(row)
  ) {
    return;
  }
  const style = getComputedStyle(viewport);
  const box = viewport.getBoundingClientRect();
  const edges = row.getBoundingClientRect();
  const inView =
    (now <= 0 || edges.top >= box.top + lengthOf(style.scrollPaddingTop) - 1) &&
    (Math.ceil(now) >= furthest ||
      edges.bottom <= box.bottom - lengthOf(style.scrollPaddingBottom) + 1);
  if (!inView) {
    row
      .closest<HTMLElement>('[role="listbox"]')
      ?.focus({ preventScroll: true });
  }
}

function lengthOf(css: string): number {
  const length = Number.parseFloat(css);
  return Number.isFinite(length) ? length : 0;
}

function endPressWithChoice(event: KeyboardEvent): void {
  if (event.key === 'Enter') {
    event.preventDefault();
  }
}
