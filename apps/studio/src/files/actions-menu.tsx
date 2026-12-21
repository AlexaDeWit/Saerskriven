import { DotsHorizontalIcon } from '@radix-ui/react-icons';
import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';
import { focusAddExisting } from '../canvas/add-existing.js';
import { focusSelectionControl } from '../canvas/selection-control.js';
import { useCloseFocus } from '../ui/close-focus.js';
import { panelPlacement } from './menu-items.js';
import styles from './menu.module.css';

/**
 * A menu of what acts on one thing, behind an icon beside that thing's name.
 * Closing it returns focus to the icon, unless an item opened an editor or a
 * picker, which takes it.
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
  const closeFocus = useCloseFocus(focusOpenEditor);

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label={label} className={className}>
        <DotsHorizontalIcon aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        {...closeFocus}
        {...panelPlacement}
        align="end"
        className={`${styles.panel} ${styles.actionsPanel}`}
        tabIndex={0}
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

/** The rule between two groups of a menu's items. */
export function MenuRule() {
  return <DropdownMenu.Separator className={styles.rule} />;
}

function focusOpenEditor(): boolean {
  return focusSelectionControl() || focusAddExisting();
}
