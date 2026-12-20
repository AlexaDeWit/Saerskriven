import { Tabs } from 'radix-ui';
import type { ReactElement, ReactNode, Ref } from 'react';
import { useTranslator } from '../messages/locale.js';
import styles from './threat-panel.module.css';

const panelTabs = ['threats', 'details'] as const;

/** Which of a panel's two tabs shows: the subject's threats or its own fields. */
export type PanelTab = (typeof panelTabs)[number];

/**
 * The tab shown, the call that shows another, the count the Threats tab
 * carries, the count of unconfirmed assumptions the Details tab carries
 * where it is above zero, and a ref to the Threats tab.
 */
export type PanelTabsProps = {
  readonly tab: PanelTab;
  readonly onTab: (tab: PanelTab) => void;
  readonly threatCount: number;
  readonly unconfirmedCount?: number;
  readonly threatsTab?: Ref<HTMLButtonElement>;
};

/**
 * Makes `frame`, the pane's own element, the root of its tabs, so the tab
 * list can sit under the heading outside the body that scrolls.
 */
export function PanelTabs({
  tabs,
  frame,
}: {
  readonly tabs: PanelTabsProps;
  readonly frame: ReactElement;
}) {
  return (
    <Tabs.Root
      asChild
      onValueChange={(value) => {
        tabs.onTab(panelTabs.find((known) => known === value) ?? 'threats');
      }}
      value={tabs.tab}
    >
      {frame}
    </Tabs.Root>
  );
}

/**
 * The Threats tab, carrying its count, and the Details tab, carrying the
 * count of unconfirmed assumptions while there is one, said in full to a
 * screen reader.
 */
export function PanelTabList({
  threatCount,
  unconfirmedCount = 0,
  threatsTab,
}: Pick<PanelTabsProps, 'threatCount' | 'unconfirmedCount' | 'threatsTab'>) {
  const { t } = useTranslator();

  return (
    <Tabs.List className={styles.tabList}>
      <Tabs.Trigger className={styles.tab} ref={threatsTab} value="threats">
        {t('panel.threats')} <span className={styles.count}>{threatCount}</span>
      </Tabs.Trigger>
      <Tabs.Trigger
        aria-label={
          unconfirmedCount > 0
            ? t('panel.details-unconfirmed', { count: unconfirmedCount })
            : undefined
        }
        className={styles.tab}
        value="details"
      >
        {t('panel.details')}
        {unconfirmedCount > 0 && (
          <>
            {' '}
            <span className={styles.count}>{unconfirmedCount}</span>
          </>
        )}
      </Tabs.Trigger>
    </Tabs.List>
  );
}

/**
 * One tab's content. Both stay mounted while the other shows, so a draft,
 * an open threat or an open record survives a visit to the other tab. The
 * content takes no Tab stop of its own, since each opens on a control.
 */
export function PanelTabContent({
  value,
  tab,
  children,
}: {
  readonly value: PanelTab;
  readonly tab: PanelTab;
  readonly children: ReactNode;
}) {
  return (
    <Tabs.Content
      className={styles.tabContent}
      forceMount
      hidden={value !== tab}
      tabIndex={-1}
      value={value}
    >
      {children}
    </Tabs.Content>
  );
}
