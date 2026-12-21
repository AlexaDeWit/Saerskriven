import { ArrowRightIcon, Cross1Icon } from '@radix-ui/react-icons';
import { useId, useRef, useState, type ReactNode } from 'react';
import { closingOn } from '../commands/binding.js';
import {
  describeContextualShortcuts,
  type ContextualShortcutId,
} from '../commands/contextual-shortcuts.js';
import { hostPlatform } from '../commands/shortcuts.js';
import { ActionsMenu, MenuRule } from '../files/actions-menu.js';
import { MenuItem } from '../files/menu-items.js';
import { useTranslator } from '../messages/locale.js';
import { useMeasured } from '../ui/measure.js';
import { VisuallyHidden } from '../ui/visually-hidden.js';
import { PanelTabList, PanelTabs, type PanelTabsProps } from './panel-tabs.js';
import styles from './threat-panel.module.css';

type PanelFrameProps = {
  readonly label: string;
  readonly heading: string;
  readonly subheading?: ReactNode;
  readonly closeLabel: string;
  readonly closeShortcut: ContextualShortcutId;
  readonly testId?: string;
  readonly collapsed?: boolean;
  readonly onToggleCollapsed?: () => void;
  readonly actions?: ReactNode;
  readonly lastActions?: ReactNode;
  readonly wide: boolean;
  readonly onToggleWidth: () => void;
  readonly onClose: () => void;
  readonly onCover?: (cover: number) => void;
  readonly tabs?: PanelTabsProps;
  readonly children: ReactNode;
};

const widthLabel = (
  wide: boolean,
): 'panel.restore-pane-width' | 'panel.widen-pane' =>
  wide ? 'panel.restore-pane-width' : 'panel.widen-pane';

/**
 * A scrolling pane with a collapsible drawer at phone widths. Its heading has
 * a menu of `actions`, the pane's width and, under a rule, `lastActions`, and
 * is followed by `subheading` where one is given.
 */
export function PanelFrame({
  label,
  heading,
  subheading,
  closeLabel,
  closeShortcut,
  testId,
  collapsed,
  onToggleCollapsed,
  actions,
  lastActions,
  wide,
  onToggleWidth,
  onClose,
  onCover,
  tabs,
  children,
}: PanelFrameProps) {
  const panel = useRef<HTMLElement>(null);
  const headingNode = useRef<HTMLHeadingElement>(null);
  const [headingOverflows, setHeadingOverflows] = useState(false);
  const keyboardDescriptionId = useId();
  const bodyId = useId();
  const { t } = useTranslator();

  useMeasured(
    headingNode,
    (node) => {
      setHeadingOverflows(node.scrollHeight > node.clientHeight);
    },
    () => {},
    { observeContent: true },
  );

  useMeasured(
    panel,
    (node, parent) => {
      onCover?.(
        (parent?.getBoundingClientRect().right ?? 0) -
          node.getBoundingClientRect().left,
      );
    },
    () => {
      onCover?.(0);
    },
    { alsoParent: true },
  );

  const frame = (
    <section
      aria-describedby={keyboardDescriptionId}
      aria-label={label}
      className={styles.panel}
      data-pane=""
      data-testid={testId}
      data-wide={wide}
      data-mobile-open={collapsed === undefined ? undefined : !collapsed}
      ref={panel}
      onKeyDownCapture={closingOn(closeShortcut, onClose)}
      onFocusCapture={(event) => {
        if (
          collapsed &&
          event.target.closest('[data-drawer-toggle]') === null
        ) {
          onToggleCollapsed?.();
        }
      }}
    >
      <VisuallyHidden id={keyboardDescriptionId}>
        {describeContextualShortcuts([closeShortcut], hostPlatform, t)}
      </VisuallyHidden>
      {collapsed !== undefined && (
        <button
          data-drawer-toggle
          aria-label={t(
            !collapsed ? 'panel.collapse-pane' : 'panel.expand-pane',
          )}
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          className={styles.drawerToggle}
          onClick={onToggleCollapsed}
          type="button"
        >
          <ArrowRightIcon aria-hidden="true" />
          {collapsed && label}
        </button>
      )}
      <header className={styles.panelHeader}>
        <h2
          className={styles.heading}
          ref={headingNode}
          tabIndex={headingOverflows ? 0 : -1}
        >
          {heading}
        </h2>
        <ActionsMenu
          className={
            actions === undefined
              ? `${styles.actions} ${styles.actionsWidthOnly}`
              : styles.actions
          }
          label={t('panel.actions-for', { name: heading })}
        >
          {actions}
          <div className={styles.widen}>
            <MenuItem onChoose={onToggleWidth}>{t(widthLabel(wide))}</MenuItem>
          </div>
          {lastActions !== undefined && <MenuRule />}
          {lastActions}
        </ActionsMenu>
        <button
          aria-label={closeLabel}
          className={styles.close}
          onClick={onClose}
          type="button"
        >
          <Cross1Icon aria-hidden="true" />
        </button>
      </header>
      {subheading}
      {tabs !== undefined && (
        <PanelTabList
          threatCount={tabs.threatCount}
          threatsTab={tabs.threatsTab}
          unconfirmedCount={tabs.unconfirmedCount}
        />
      )}
      <div className={styles.body} id={bodyId}>
        {children}
      </div>
    </section>
  );

  return tabs === undefined ? frame : <PanelTabs frame={frame} tabs={tabs} />;
}
