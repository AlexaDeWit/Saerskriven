import type { ElementId } from '@saerskriven/model';
import { DotsHorizontalIcon } from '@radix-ui/react-icons';
import { DropdownMenu } from 'radix-ui';
import { useCallback, useRef, type ReactNode } from 'react';
import { focusAddExisting } from '../canvas/add-existing.js';
import { focusFirstSelectedOrCanvas } from '../canvas/edits.js';
import { focusSelectionControl } from '../canvas/selection-control.js';
import { sameSelection } from '../store/selection.js';
import { modelStore } from '../store/store.js';
import { useCloseFocus } from '../ui/close-focus.js';
import { panelPlacement } from './menu-items.js';
import styles from './menu.module.css';

/**
 * A menu of what acts on one thing, behind an icon beside that thing's name.
 * Closing it returns focus to the icon, unless an item opened an editor or a
 * picker, which takes it, or changed the selection or took the icon away with
 * the thing, which leaves focus where the item put it, or else to the selection
 * or the canvas.
 */
export function ActionsMenu({
  label,
  className,
  children,
}: {
  readonly label: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const openedOn = useRef<readonly ElementId[]>([]);
  const elsewhere = useCallback((): boolean => {
    if (focusOpenEditor()) {
      return true;
    }
    const { selection } = modelStore.getState();
    const moved =
      trigger.current === null || !sameSelection(openedOn.current, selection);
    if (moved && !focusPlaced()) {
      focusFirstSelectedOrCanvas();
    }
    return moved;
  }, []);
  const closeFocus = useCloseFocus(elsewhere);

  return (
    <DropdownMenu.Root
      modal={false}
      onOpenChange={(open) => {
        if (open) {
          openedOn.current = modelStore.getState().selection;
        }
      }}
    >
      <DropdownMenu.Trigger
        aria-label={label}
        className={className}
        ref={trigger}
      >
        <DotsHorizontalIcon aria-hidden="true" />
      </DropdownMenu.Trigger>
      <MenuContent align="end" closeFocus={closeFocus}>
        {children}
      </MenuContent>
    </DropdownMenu.Root>
  );
}

/**
 * The same menu opened at a point of the window, `at`, rather than from an
 * icon, for as long as it is mounted. Closing it calls `onClose`, and
 * `onReturn` to place focus where neither an item, a press elsewhere nor the
 * same menu opened again has.
 */
export function ActionsMenuAt({
  label,
  at,
  onClose,
  onReturn,
  children,
}: {
  readonly label: string;
  readonly at: { readonly x: number; readonly y: number };
  readonly onClose: () => void;
  readonly onReturn: () => void;
  readonly children: ReactNode;
}) {
  const elsewhere = useCallback((): boolean => {
    if (!focusOpenEditor() && document.activeElement === document.body) {
      onReturn();
    }
    return true;
  }, [onReturn]);
  const closeFocus = useCloseFocus(elsewhere);

  return (
    <DropdownMenu.Root
      modal={false}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
    >
      <DropdownMenu.Trigger
        aria-label={label}
        className={styles.point}
        style={{ left: at.x, top: at.y }}
        tabIndex={-1}
      />
      <MenuContent align="start" closeFocus={closeFocus}>
        {children}
      </MenuContent>
    </DropdownMenu.Root>
  );
}

function MenuContent({
  align,
  closeFocus,
  children,
}: {
  readonly align: 'start' | 'end';
  readonly closeFocus: ReturnType<typeof useCloseFocus>;
  readonly children: ReactNode;
}) {
  return (
    <DropdownMenu.Content
      {...closeFocus}
      {...panelPlacement}
      align={align}
      className={`${styles.panel} ${styles.actionsPanel}`}
      tabIndex={0}
    >
      {children}
    </DropdownMenu.Content>
  );
}

/** The rule between two groups of a menu's items. */
export function MenuRule() {
  return <DropdownMenu.Separator className={styles.rule} />;
}

function focusPlaced(): boolean {
  const active = document.activeElement;
  return (
    active !== null &&
    active !== document.body &&
    active.closest('[role="menu"]') === null
  );
}

function focusOpenEditor(): boolean {
  return focusSelectionControl() || focusAddExisting();
}
