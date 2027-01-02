import { elementsById } from '@saerskriven/model';
import { useEffect, useState } from 'react';
import type { PaneCover } from '../canvas/viewport.js';
import { useKeeps } from '../files/capabilities.js';
import { MenuCommand } from '../files/menu-items.js';
import { NotKept } from '../files/not-kept.js';
import { useTranslator } from '../messages/locale.js';
import { modelStore, useModelStore } from '../store/store.js';
import {
  AddWords,
  useAddingWords,
  holdsTextIn,
  useUnaddedText,
  wordsKey,
} from './adding.js';
import { AlsoOn } from './also-on.js';
import { ElementActions } from './element-actions.js';
import {
  ElementPropertiesEditor,
  type ElementPropertyDrafts,
} from './element-properties.js';
import { PanelFrame, PanelPage } from './panel-frame.js';
import { PanelTabContent, type PanelTab } from './panel-tabs.js';
import { unconfirmedOn } from './records.js';
import {
  ThreatList,
  type HeldDrafts,
  type OpenThreats,
} from './threat-list.js';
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
  readonly reading?: OpenThreats;
  readonly focusing: boolean;
  readonly onFocused: () => void;
  readonly onClose: () => void;
  readonly wide: boolean;
  readonly onToggleWidth: () => void;
  readonly onCover?: (cover: PaneCover) => void;
};

/**
 * The panel for the selected element, headed by its name: its threats on one
 * tab, which a selection opens on, and its own fields on Details, which it
 * opens on where a field there was left holding text to add.
 */
export function ThreatPanel({
  subject,
  drafts,
  propertyDrafts,
  reading,
  focusing,
  onFocused,
  onClose,
  wide,
  onToggleWidth,
  onCover,
}: ThreatPanelProps) {
  const threatCount = useModelStore((state) => attachedThreats(state).length);
  const openCount = useModelStore(
    (state) =>
      attachedThreats(state).filter(({ status }) => status === 'open').length,
  );
  const unconfirmedCount = useModelStore((state) =>
    unconfirmedOn(state.present, subject.element.id),
  );
  const elements = useModelStore((state) => state.present.elements);
  const unadded = useUnaddedText();
  const [tab, setTab] = useState<PanelTab>(() =>
    holdsTextIn(
      unadded,
      wordsKey.details(subject.element.id),
      modelStore.getState().present,
    )
      ? 'details'
      : 'threats',
  );
  const [collapsed, setCollapsed] = useState(true);
  if (focusing && collapsed) {
    setCollapsed(false);
  }
  const words = useAddingWords(wordsKey.threats(subject.element.id));
  const adding = words.addingOf('threat');
  const { home } = adding;
  const { t, locale } = useTranslator();
  const keepsStrays = useKeeps('threats-on-boundaries-and-notes');
  const keepsThreats =
    keepsStrays ||
    (subject.element.kind !== 'trust-boundary' &&
      subject.element.kind !== 'text');

  if (focusing && tab !== 'threats') {
    setTab('threats');
  }

  useEffect(() => {
    if (!focusing) {
      return;
    }
    if (adding.open) {
      document
        .querySelector<HTMLElement>(
          '[data-pane] [data-record-finder="threat"] input',
        )
        ?.focus();
    } else {
      home();
    }
    onFocused();
  }, [adding.open, focusing, home, onFocused]);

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
  const heading = elementHeading(element, elementsById(elements), t);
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
      heading={heading}
      subheading={<AlsoOn elementId={element.id} />}
      summary={new Intl.ListFormat(locale, { type: 'unit' }).format([
        t('panel.threat-count', { count: threatCount }),
        ...(openCount > 0 ? [t('panel.open-count', { count: openCount })] : []),
      ])}
      tabs={{ tab, onTab: setTab, threatCount, unconfirmedCount }}
    >
      <PanelTabContent tab={tab} value="threats">
        <PanelPage
          foot={
            <AddWords
              adds={keepsThreats ? ['threat'] : []}
              label={t('panel.add-to', { name: heading })}
              words={words}
            >
              <NotKept
                features={
                  keepsThreats ? [] : ['threats-on-boundaries-and-notes']
                }
              />
            </AddWords>
          }
        >
          <ThreatList
            adding={adding}
            drafts={drafts}
            element={element}
            reading={reading}
          />
        </PanelPage>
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
