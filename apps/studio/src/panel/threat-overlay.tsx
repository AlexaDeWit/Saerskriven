import {
  holdsTextFor,
  UnaddedTextProvider,
  type UnaddedText,
} from './adding.js';
import type { ElementPropertyDrafts } from './element-properties.js';
import { memo, useCallback, useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { focusElement } from '../canvas/edits.js';
import type { PaneCover } from '../canvas/viewport.js';
import { selectedElements } from '../store/selectors.js';
import { modelStore, useModelStore } from '../store/store.js';
import { holdUnadded } from '../ui/typed-text.js';
import { ModelPanel } from './model-panel.js';
import { hideModelPanel, panelFocusHandler } from './panel-focus.js';
import type { RefusedField } from './refusals.js';
import type { HeldDrafts, OpenThreats } from './threat-list.js';
import { ThreatPanel } from './threat-panel.js';
import { panelSubject } from './threats.js';

type Held = {
  readonly sitting: number;
  readonly drafts: HeldDrafts;
  readonly propertyDrafts: ElementPropertyDrafts;
  readonly unadded: UnaddedText;
  readonly reading: OpenThreats;
  readonly model: RefusedField | undefined;
};

const freshHeld = (sitting: number): Held => ({
  sitting,
  drafts: new Map(),
  propertyDrafts: new Map(),
  unadded: new Map(),
  reading: new Map(),
  model: undefined,
});

/** Draws the pane for the selection or the model, retaining drafts, text not yet added, each element's open threat and pane width across both. Canvas-only parent renders do not rerender the pane. */
export const ThreatOverlay = memo(function ThreatOverlay({
  onCover,
}: {
  readonly onCover?: (cover: PaneCover) => void;
}) {
  const subject = useModelStore(useShallow(panelSubject));
  const sitting = useModelStore((state) => state.sitting);
  const [held, setHeld] = useState<Held>(() => freshHeld(sitting));
  const selection = useModelStore(selectedElements);
  const selectionKey = selection.join(':');
  const [closed, setClosed] = useState<string | undefined>(undefined);
  const [wide, setWide] = useState(false);
  const [focusing, setFocusing] = useState(false);
  const selected = subject?.kind === 'element' ? subject.element.id : undefined;

  if (closed !== undefined && closed !== selectionKey) {
    setClosed(undefined);
  }

  if (held.sitting !== sitting) {
    setHeld(freshHeld(sitting));
  }

  const take = useCallback((): boolean => {
    if (subject?.kind !== 'element') {
      return false;
    }
    setClosed(undefined);
    setFocusing(true);
    return true;
  }, [subject]);

  const heldModel = useCallback((draft: RefusedField | undefined) => {
    setHeld((current) =>
      current.model === draft ? current : { ...current, model: draft },
    );
  }, []);

  const focused = useCallback(() => {
    setFocusing(false);
  }, []);

  const close = useCallback(() => {
    setClosed(selectionKey);
    const target = selection[0];
    if (target !== undefined) {
      focusElement(target);
    }
  }, [selection, selectionKey]);

  useEffect(() => panelFocusHandler(take), [take]);
  useEffect(
    () =>
      holdUnadded(() =>
        holdsTextFor(held.unadded, modelStore.getState().present),
      ),
    [held.unadded],
  );

  if (
    subject === undefined ||
    (closed !== undefined && closed === selectionKey)
  ) {
    return null;
  }

  if (subject.kind === 'model') {
    return (
      <UnaddedTextProvider value={held.unadded}>
        <ModelPanel
          drafts={held.drafts}
          held={held.model}
          key={sitting}
          onHeld={heldModel}
          onClose={hideModelPanel}
          onCover={onCover}
          onToggleWidth={() => {
            setWide((value) => !value);
          }}
          wide={wide}
        />
      </UnaddedTextProvider>
    );
  }

  return (
    <UnaddedTextProvider value={held.unadded}>
      <ThreatPanel
        drafts={held.drafts}
        propertyDrafts={held.propertyDrafts}
        reading={held.reading}
        focusing={focusing}
        key={selected}
        onClose={close}
        onCover={onCover}
        wide={wide}
        onToggleWidth={() => {
          setWide((value) => !value);
        }}
        onFocused={focused}
        subject={subject}
      />
    </UnaddedTextProvider>
  );
});
