import { elementsById } from '@saerskriven/model';
import { useEffect, useRef, useState } from 'react';
import { MenuCommand } from '../files/menu-items.js';
import { useTranslator } from '../messages/locale.js';
import { useModelStore } from '../store/store.js';
import { AlsoOn } from './also-on.js';
import { ElementActions } from './element-actions.js';
import {
  ElementPropertiesEditor,
  type ElementPropertyDrafts,
} from './element-properties.js';
import { PanelFrame } from './panel-frame.js';
import { PanelTabContent, type PanelTab } from './panel-tabs.js';
import { unconfirmedOn } from './records.js';
import { ThreatList, type HeldDrafts } from './threat-list.js';
import {
  attachedThreats,
  elementHeading,
  type PanelSubject,
} from './threats.js';

/** The selected subject, retained drafts, focus, and pane controls. */
export type ThreatPanelProps = {
  readonly subject: Extract<PanelSubject, { readonly kind: 'element' }>;
  readonly drafts: HeldDrafts;
  readonly propertyDrafts?: ElementPropertyDrafts;
  readonly focusing: boolean;
  readonly onFocused: () => void;
  readonly onClose: () => void;
  readonly wide: boolean;
  readonly onToggleWidth: () => void;
  readonly onCover?: (cover: number) => void;
};

/**
 * The panel for the selected element, headed by its name: its threats on one
 * tab, which every selection opens on, and its own fields on Details.
 */
export function ThreatPanel({
  subject,
  drafts,
  propertyDrafts,
  focusing,
  onFocused,
  onClose,
  wide,
  onToggleWidth,
  onCover,
}: ThreatPanelProps) {
  const threatCount = useModelStore((state) => attachedThreats(state).length);
  const unconfirmedCount = useModelStore((state) =>
    unconfirmedOn(state.present, subject.element.id),
  );
  const elements = useModelStore((state) => state.present.elements);
  const [tab, setTab] = useState<PanelTab>('threats');
  const [collapsed, setCollapsed] = useState(true);
  if (focusing && collapsed) {
    setCollapsed(false);
  }
  const addControl = useRef<HTMLButtonElement>(null);
  const { t } = useTranslator();

  if (focusing && tab !== 'threats') {
    setTab('threats');
  }

  useEffect(() => {
    if (!focusing) {
      return;
    }
    addControl.current?.focus();
    onFocused();
  }, [focusing, onFocused]);

  const frame = {
    collapsed,
    onToggleCollapsed: () => {
      setCollapsed((value) => !value);
    },
    closeLabel: t('panel.close-threats'),
    closeShortcut: 'close-threat-panel',
    label: t('panel.threats'),
    onClose,
    onCover,
    onToggleWidth,
    testId: 'threat-panel',
    wide,
  } as const;

  const { element } = subject;
  return (
    <PanelFrame
      {...frame}
      actions={
        <ElementActions
          element={element}
          onOpen={() => {
            setCollapsed(true);
          }}
        />
      }
      lastActions={<MenuCommand command="delete-from-model" />}
      heading={elementHeading(element, elementsById(elements), t)}
      subheading={<AlsoOn elementId={element.id} />}
      tabs={{ tab, onTab: setTab, threatCount, unconfirmedCount }}
    >
      <PanelTabContent tab={tab} value="threats">
        <ThreatList drafts={drafts} element={element} home={addControl} />
      </PanelTabContent>
      <PanelTabContent tab={tab} value="details">
        <ElementPropertiesEditor
          drafts={propertyDrafts}
          elementId={element.id}
        />
      </PanelTabContent>
    </PanelFrame>
  );
}
