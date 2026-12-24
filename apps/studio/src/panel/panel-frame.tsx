import {
  ChevronDownIcon,
  ChevronUpIcon,
  Cross1Icon,
} from '@radix-ui/react-icons';
import { useId, useRef, useState, type ReactNode } from 'react';
import { uncovered, type PaneCover } from '../canvas/viewport.js';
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
  readonly headingField?: ReactNode;
  readonly subheading?: ReactNode;
  readonly summary?: string;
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
  readonly onCover?: (cover: PaneCover) => void;
  readonly tabs?: PanelTabsProps;
  readonly children: ReactNode;
};

const widthLabel = (
  wide: boolean,
): 'panel.restore-pane-width' | 'panel.widen-pane' =>
  wide ? 'panel.restore-pane-width' : 'panel.widen-pane';

/**
 * A pane of one or more {@link PanelPage}s. At phone width it folds into a bar
 * at the foot of the window, which names what the pane is on and gives
 * `summary`, and covers the foot of the canvas in place of its side. Its
 * heading has a menu of `actions`, the pane's width and, under a rule,
 * `lastActions`, and is followed by `subheading` where one is given.
 * `headingField` takes the heading's place where what heads the pane is
 * edited there.
 */
export function PanelFrame({
  label,
  heading,
  headingField,
  subheading,
  summary,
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
      const bar = node.querySelector<HTMLElement>(
        '[data-drawer-toggle][aria-expanded="false"]',
      );
      const canvas = parent?.getBoundingClientRect();
      const pane = node.getBoundingClientRect();
      onCover?.(
        bar !== null && bar.offsetParent !== null
          ? { side: 0, foot: (canvas?.bottom ?? 0) - pane.top }
          : { side: (canvas?.right ?? 0) - pane.left, foot: 0 },
      );
    },
    () => {
      onCover?.(uncovered);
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
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          aria-label={collapsed ? undefined : t('panel.collapse-pane')}
          className={styles.drawerToggle}
          onClick={onToggleCollapsed}
          type="button"
        >
          {collapsed ? (
            <>
              <span className={styles.barName}>{heading}</span>{' '}
              <span className={styles.barSummary}>{summary}</span>{' '}
              <VisuallyHidden>{t('panel.expand-pane')}</VisuallyHidden>
              <ChevronUpIcon aria-hidden="true" />
            </>
          ) : (
            <ChevronDownIcon aria-hidden="true" />
          )}
        </button>
      )}
      <header className={styles.panelHeader}>
        {headingField === undefined ? (
          <h2
            className={styles.heading}
            ref={headingNode}
            tabIndex={headingOverflows ? 0 : -1}
          >
            {heading}
          </h2>
        ) : (
          <div className={styles.headingField}>
            <VisuallyHidden>
              <h2>{heading}</h2>
            </VisuallyHidden>
            {headingField}
          </div>
        )}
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
          unconfirmedCount={tabs.unconfirmedCount}
        />
      )}
      <div className={styles.pages} id={bodyId}>
        {children}
      </div>
    </section>
  );

  return tabs === undefined ? frame : <PanelTabs frame={frame} tabs={tabs} />;
}

/** A page of a pane: a body that scrolls, over `foot`, the row that adds to it. */
export function PanelPage({
  foot,
  children,
}: {
  readonly foot: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <>
      <div className={styles.body}>{children}</div>
      <div className={styles.foot}>{foot}</div>
    </>
  );
}
