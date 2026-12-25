import {
  diagramsOf,
  mergeElements,
  mergeOutcome,
  type ElementId,
  type Model,
} from '@saerskriven/model';
import { Result } from 'effect';
import { featuresMadeBy } from '../files/capabilities.js';
import { formatOf } from '../files/session.js';
import { formatNames } from '../format-names.js';
import { diagramTitle } from '../messages/diagram-title.js';
import { sentences } from '../messages/said.js';
import { Action } from '../store/actions.js';
import { elementById, selectedElement } from '../store/selectors.js';
import type { State } from '../store/state.js';
import { changedModel, dispatch, modelStore } from '../store/store.js';
import { entriesOf, openPicker, type ExistingEntry } from './add-existing.js';
import { announce, announceDrawn, spokenElement } from './announcements.js';
import { focusElement } from './edits.js';

/**
 * The one element selected, where the model holds another element of its
 * kind to merge into it, and undefined otherwise.
 */
export function mergeTarget(state: State): ElementId | undefined {
  const selected = selectedElement(state);
  const kept =
    selected === undefined ? undefined : elementById(state, selected);
  return kept !== undefined &&
    state.present.elements.some(
      ({ id, kind }) => id !== kept.id && kind === kept.kind,
    )
    ? kept.id
    : undefined;
}

/** Whether Merge an element into this one has an element to keep and another of its kind to merge. */
export function mergeable(state: State): boolean {
  return mergeTarget(state) !== undefined;
}

/**
 * Every element of the kind of the one `intoId` names but that one, in the
 * model's order, each with the diagrams that place it. Where `sharing` is
 * false, as while the open file's format does not keep an element on several
 * diagrams, only those whose merge leaves the element kept on one diagram at
 * most, or on none it was not already on.
 */
export function mergeEntries(
  model: Model,
  intoId: ElementId,
  sharing = true,
): readonly ExistingEntry[] {
  const into = model.elements.find(({ id }) => id === intoId);
  return into === undefined
    ? []
    : entriesOf(
        model,
        model.elements.filter(
          ({ id, kind }) =>
            id !== intoId &&
            kind === into.kind &&
            (sharing || staysUnshared(model, id, intoId)),
        ),
      );
}

/** Opens the picker on the element to merge into the one selected, where {@link mergeTarget} finds one. */
export function openMergeInto(): void {
  const into = mergeTarget(modelStore.getState());
  if (into !== undefined) {
    openPicker({ kind: 'merge', into });
  }
}

/**
 * Merges `elementId` into `intoId` as one undo step, then selects and
 * focuses the element kept and says what was merged and the diagrams where
 * its placement was dropped. A refusal is the failure notice's to say. A
 * merge that would make the model hold what the open file's format does not
 * keep is refused, and a drawn line says what and that Convert keeps it.
 */
export function mergeInto(elementId: ElementId, intoId: ElementId): boolean {
  const state = modelStore.getState();
  const merged = elementById(state, elementId);
  const kept = elementById(state, intoId);
  const outcome = mergeElements(state.present, elementId, intoId);
  const lost = Result.isSuccess(outcome)
    ? featuresMadeBy(state, state.present, outcome.success)
    : [];
  if (lost.length > 0) {
    announceDrawn((t) =>
      t('notice.merge-not-kept', {
        format: formatNames[formatOf(state.file)],
        features: lost.map((feature) => t(`enums.feature-${feature}`)),
      }),
    );
    return false;
  }
  const dropped = mergeOutcome(state.present, elementId, intoId).dropped.map(
    ({ title }) => title,
  );
  if (
    !changedModel(Action.MergeElements({ elementId, intoId })) ||
    merged === undefined ||
    kept === undefined
  ) {
    return false;
  }
  dispatch(Action.Select({ elementIds: [intoId] }));
  focusElement(intoId);
  announce((t) =>
    sentences(
      t('canvas.merged', {
        element: spokenElement(t, merged),
        into: spokenElement(t, kept),
      }),
      dropped.length === 0
        ? ''
        : t('canvas.merge-dropped', {
            diagrams: dropped.map((title) => diagramTitle(title, t)),
          }),
    ),
  );
  return true;
}

function staysUnshared(
  model: Model,
  elementId: ElementId,
  intoId: ElementId,
): boolean {
  const placed = diagramsOf(model, intoId);
  const joined = new Set(
    [...placed, ...diagramsOf(model, elementId)].map(({ id }) => id),
  );
  return joined.size <= Math.max(1, placed.length);
}
