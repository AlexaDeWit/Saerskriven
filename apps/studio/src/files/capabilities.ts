import {
  capabilitiesOf,
  featuresLostByEdit,
  featuresNotKept,
  type FormatName,
  type ModelFeature,
} from '@saerskriven/formats';
import { formatNames } from '../format-names.js';
import type { Said } from '../messages/said.js';
import type { Model } from '@saerskriven/model';
import { useState } from 'react';
import { FileLifecycle, type State } from '../store/state.js';
import { useModelStore } from '../store/store.js';
import { formatOf } from './session.js';

const notKeptBy: Record<FormatName, ReadonlySet<ModelFeature>> = {
  'threat-dragon': notKeptByFormat('threat-dragon'),
  'saerskriven-yaml': notKeptByFormat('saerskriven-yaml'),
};

/**
 * The features the open file's format does not keep as designed, which the
 * studio leaves off while that file is open. A new model and a Saerskriven
 * YAML file keep everything.
 */
export function notKeptIn(file: FileLifecycle): ReadonlySet<ModelFeature> {
  return notKeptBy[formatOf(file)];
}

/** Whether the open file's format keeps `feature` as designed. */
export function keeps(
  state: Pick<State, 'file'>,
  feature: ModelFeature,
): boolean {
  return !notKeptIn(state.file).has(feature);
}

/**
 * Whether the open file's format leaves anything off, so Convert to a
 * Saerskriven model has something to turn on.
 */
export function convertible(state: Pick<State, 'file'>): boolean {
  return notKeptIn(state.file).size > 0;
}

/**
 * The line saying the open file's format does not keep `features`, as the
 * studio says it where it leaves their controls off.
 */
export function notKeptSaid(
  state: Pick<State, 'file'>,
  ...features: readonly ModelFeature[]
): Said {
  return (speak) =>
    speak('panel.not-kept', {
      format: formatNames[formatOf(state.file)],
      features: features.map((feature) => speak(`enums.feature-${feature}`)),
    });
}

/**
 * The features `after` holds that the open file's format does not keep as
 * designed and `before` did not, which a save to that file would lose.
 */
export function featuresMadeBy(
  state: Pick<State, 'file'>,
  before: Model,
  after: Model,
): readonly ModelFeature[] {
  return FileLifecycle.$is('Opened')(state.file) && convertible(state)
    ? featuresLostByEdit(state.file.source, before, after)
    : [];
}

/** {@link keeps} for a component, following the open file. */
export function useKeeps(feature: ModelFeature): boolean {
  return useModelStore((state) => keeps(state, feature));
}

function notKeptByFormat(format: FormatName): ReadonlySet<ModelFeature> {
  return new Set(featuresNotKept(capabilitiesOf(format)));
}

/**
 * Whether a control shown only while `shown` holds stays shown: once `shown`
 * has held for `of`, the control stays while the component is mounted and
 * `of` is the same, so removing the last entry a format does not keep leaves
 * the control, and focus, where it was. Another `of` starts again.
 */
export function useStaysShown(shown: boolean, of: string): boolean {
  const [held, setHeld] = useState<string | undefined>(shown ? of : undefined);
  if (shown && held !== of) {
    setHeld(of);
  }
  return shown || held === of;
}
