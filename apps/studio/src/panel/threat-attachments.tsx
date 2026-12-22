import type { ElementId, Threat } from '@saerskriven/model';
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeeps, useStaysShown } from '../files/capabilities.js';
import { useTranslator } from '../messages/locale.js';
import { elementsAndDiagrams } from '../store/selectors.js';
import { useModelStore } from '../store/store.js';
import { ChoicesField, type Choice } from '../ui/choice-field.js';
import { useShownOrder } from './shown-order.js';
import styles from './threat-panel.module.css';
import { threatAttachments, threatPlaces } from './threats.js';

/** One threat's attachments and the calls that change them. */
export type AttachmentLineProps = {
  readonly threat: Threat;
  readonly onAttach: (elementId: ElementId) => void;
  readonly onDetach: (elementId: ElementId) => void;
  readonly onModelLink: (applies: boolean) => void;
};

const wholeModel = 'whole-model' as const;

type Place = ElementId | typeof wholeModel;

/**
 * What one threat is on, as one line that names it, with a list behind it of
 * everything it can be on, each put on or taken off by a press. The list
 * holds the order it had as the threat opened, what the threat was on then
 * first. The change that takes the threat's last reference removes the
 * threat, so the line goes with it and the panel takes focus from there.
 * While the open file's format keeps no threat on the whole model, the list
 * leaves that off unless the threat applies to it, and while it keeps no
 * threat on a trust boundary or a text, it leaves those off too, except for
 * one the threat was on while the line has been there, so taking it off can be
 * put back.
 */
export function AttachmentLine({
  threat,
  onAttach,
  onDetach,
  onModelLink,
}: AttachmentLineProps) {
  const model = useModelStore(useShallow(elementsAndDiagrams));
  const { t, locale } = useTranslator();
  const keepsStrays = useKeeps('threats-on-boundaries-and-notes');
  const modelOffered = useStaysShown(
    useKeeps('model-wide-threats') || threat.appliesToModel,
    threat.id,
  );
  const places = threatPlaces(model, useHeldBy(threat), keepsStrays, t);
  const on = new Set<Place>([
    ...(threat.appliesToModel ? [wholeModel] : []),
    ...threat.elements,
  ]);
  const offered: readonly Choice<Place>[] = [
    ...(modelOffered
      ? [{ id: wholeModel, text: { label: t('panel.whole-model') } } as const]
      : []),
    ...places.filter(({ id }) => on.has(id)),
    ...places.filter(({ id }) => !on.has(id)),
  ];
  const choices = useShownOrder(offered);
  const named = [
    ...(threat.appliesToModel ? [t('panel.whole-model')] : []),
    ...threatAttachments(model, threat, t).map(({ label }) => label),
  ];

  return (
    <fieldset className={styles.records}>
      <legend>{t('panel.on')}</legend>
      <ChoicesField
        choices={choices}
        chosen={on}
        label={t('panel.attached-elements')}
        onToggle={(id) => {
          if (id === wholeModel) {
            onModelLink(!threat.appliesToModel);
          } else if (threat.elements.includes(id)) {
            onDetach(id);
          } else {
            onAttach(id);
          }
        }}
        shown={
          named.length === 0
            ? t('panel.no-element')
            : new Intl.ListFormat(locale, { type: 'unit' }).format(named)
        }
      />
    </fieldset>
  );
}

function useHeldBy({ id, elements }: Threat): readonly ElementId[] {
  const [held, setHeld] = useState({ id, elements });
  const before = held.id === id ? held.elements : [];
  const joined = elements.filter((element) => !before.includes(element));
  if (held.id !== id || joined.length > 0) {
    setHeld({ id, elements: [...before, ...joined] });
  }
  return [...before, ...joined];
}
