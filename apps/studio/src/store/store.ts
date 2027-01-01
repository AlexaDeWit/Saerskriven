import type { Model } from '@saerskriven/model';
import { Result } from 'effect';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { activeLocale } from '../messages/locale.js';
import { Action } from './actions.js';
import { developmentModel } from './development-model.js';
import { reduce } from './reducer.js';
import {
  browserRecoveryStorage,
  browserRestoreMark,
  inertRestoreMark,
  RecoveryProblem,
  RecoveryStorageFailure,
  recoverySnapshot,
  restoredState,
  type RecoverySnapshot,
  type RecoveryStorage,
  type RestoreMark,
} from './recovery-storage.js';
import {
  StudioFailure,
  initialState,
  placeholderIn,
  type State,
} from './state.js';
import { browserStoreSync, type StoreSync, type SyncedState } from './sync.js';

type ModelStoreRuntime = {
  readonly modelStore: StoreApi<State>;
  readonly dispatch: (
    action: Action,
  ) => Result.Result<void, RecoveryStorageFailure>;
  readonly joinOtherTabs: () => () => void;
};

type ChangeKind = Pick<SyncedState, 'opensAnother' | 'saves'>;

const sameModel: ChangeKind = { opensAnother: false, saves: false };

/**
 * Creates a store that restores and replaces one recovery snapshot and
 * publishes every changed result to the other tabs. A followed result is
 * theirs already, so following neither writes nor publishes. `joinOtherTabs`
 * answers a tab opened later with the history this one holds, and asks the tabs
 * already open for theirs. It asks nothing where the start left a stored
 * snapshot unread, since the model those tabs hold is that snapshot's. The
 * first answer is taken, and only while the tab is still on the model it
 * started with and has followed no other. A start that
 * restores raises `mark`, and one that finds it raised opens `fallback` and
 * leaves the snapshot alone.
 */
export function createModelStore(
  storage: RecoveryStorage,
  sync: StoreSync,
  fallback = placeholderIn(activeLocale()),
  mark = inertRestoreMark,
): ModelStoreRuntime {
  const modelStore = createStore<State>(() =>
    startState(storage, fallback, mark),
  );
  let unanswered = true;
  let publishedSinceStart = false;

  const publish = (state: State, change: ChangeKind): void => {
    publishedSinceStart = true;
    sync.publish({ ...syncedState(state), ...change });
  };

  const dispatch = (
    action: Action,
  ): Result.Result<void, RecoveryStorageFailure> => {
    const before = modelStore.getState();
    const reduced = reduce(before, action);
    const followed = action._tag === 'Followed';
    const stored =
      followed || !recoverableChanged(before, reduced)
        ? undefined
        : action._tag === 'Closed'
          ? storage.clear()
          : storage.replace(
              recoverySnapshot(
                reduced.present,
                reduced.present !== reduced.saved,
                reduced.file,
                reduced.activeDiagram,
              ),
            );
    const next = settled(before, reduced, action, stored);
    modelStore.setState(next, true);
    if (followed || next.sitting !== before.sitting) {
      unanswered = false;
    }
    if (!followed && resultChanged(before, next)) {
      publish(next, {
        opensAnother: next.sitting !== before.sitting,
        saves: action._tag === 'Saved',
      });
    }
    return stored ?? Result.succeed(undefined);
  };

  const joined = (theirs: SyncedState): void => {
    if (!unanswered) {
      return;
    }
    if (!publishedSinceStart) {
      dispatch(Action.Followed({ state: theirs }));
      return;
    }
    const state = {
      ...onHistoryOf(theirs, modelStore.getState()),
      ...sameModel,
    };
    dispatch(Action.Followed({ state }));
    publish(modelStore.getState(), sameModel);
  };

  const joinOtherTabs = (): (() => void) => {
    const stopAnswering = sync.answer(() => {
      const state = modelStore.getState();
      return state.past.length === 0 && state.future.length === 0
        ? undefined
        : { ...syncedState(state), ...sameModel };
    });
    const stopAsking = modelStore.getState().recoveryUnread
      ? undefined
      : sync.ask(joined);
    return () => {
      stopAnswering();
      stopAsking?.();
    };
  };

  return { modelStore, dispatch, joinOtherTabs };
}

const runtime = createModelStore(
  browserRecoveryStorage,
  browserStoreSync,
  developmentModel() ?? placeholderIn(activeLocale()),
  browserRestoreMark,
);

/** The studio's one vanilla model store. */
export const modelStore = runtime.modelStore;

/** Reduces an action and returns the recovery storage outcome. */
export const dispatch = runtime.dispatch;

/**
 * Joins the undo history the other open tabs hold, and shares this tab's with
 * one opened later. Returns the function that stops both.
 */
export const joinOtherTabs = runtime.joinOtherTabs;

/** Dispatches `action` and answers whether the model on screen moved. */
export function changedModel(action: Action): boolean {
  const before = modelStore.getState().present;
  dispatch(action);
  return modelStore.getState().present !== before;
}

/**
 * Runs `changed` whenever an action moves the model on screen, the selection,
 * or the open inline field. Returns the unsubscribe.
 */
export function onCanvasOrPanelChange(changed: () => void): () => void {
  return modelStore.subscribe((state, previous) => {
    if (
      state.present !== previous.present ||
      state.selection !== previous.selection ||
      state.inlineEditor !== previous.inlineEditor
    ) {
      changed();
    }
  });
}

/** Subscribes a component to one store selector. */
export function useModelStore<Selected>(
  select: (state: State) => Selected,
): Selected {
  return useStore(modelStore, select);
}

function startState(
  storage: RecoveryStorage,
  fallback: Model,
  mark: RestoreMark,
): State {
  return storage.load().pipe(
    Result.match({
      onFailure: (failure) => unreadStart(fallback, startupFailure(failure)),
      onSuccess: (snapshot) =>
        snapshot === undefined
          ? initialState(fallback)
          : restoreStart(snapshot, fallback, mark),
    }),
  );
}

function restoreStart(
  snapshot: RecoverySnapshot,
  fallback: Model,
  mark: RestoreMark,
): State {
  if (mark.raised()) {
    mark.lower();
    return unreadStart(
      fallback,
      StudioFailure.StoredRecoveryRejected({
        problem: RecoveryProblem.RestoreUnfinished(),
      }),
    );
  }
  mark.raise();
  return restoredState(snapshot);
}

function unreadStart(fallback: Model, lastFailure: StudioFailure): State {
  return { ...initialState(fallback), lastFailure, recoveryUnread: true };
}

function settled(
  before: State,
  reduced: State,
  action: Action,
  stored: Result.Result<void, RecoveryStorageFailure> | undefined,
): State {
  if (stored === undefined) {
    return reduced;
  }
  const closing = action._tag === 'Closed';
  if (Result.isFailure(stored)) {
    return {
      ...(closing ? before : reduced),
      recoveryCurrent: closing ? before.recoveryCurrent : false,
      recoveryUnread: before.recoveryUnread,
      lastFailure: StudioFailure.RecoveryUnavailable({
        problem: stored.failure.problem,
      }),
    };
  }
  return { ...reduced, recoveryCurrent: !closing, recoveryUnread: false };
}

/**
 * What `own` holds with the steps `theirs` took before it: `theirs` is the
 * state `own` started from, with the history the start could not restore. Its
 * redo steps stay where `own` has taken no step, as where it only saved.
 */
function onHistoryOf(
  theirs: SyncedState,
  own: State,
): Omit<SyncedState, keyof ChangeKind> {
  const reachable = [own.present, ...own.past, ...own.future];
  const steps = own.past.length + own.future.length;
  return {
    ...syncedState(own),
    past: [...theirs.past, ...own.past],
    future: steps === 0 ? theirs.future : own.future,
    saved: reachable.includes(own.saved) ? own.saved : theirs.saved,
  };
}

function syncedState(state: State): Omit<SyncedState, keyof ChangeKind> {
  return {
    present: state.present,
    past: state.past,
    future: state.future,
    saved: state.saved,
    file: state.file,
    recoveryCurrent: state.recoveryCurrent,
  };
}

function startupFailure(failure: RecoveryStorageFailure): StudioFailure {
  return RecoveryStorageFailure.$match(failure, {
    Rejected: ({ problem }) =>
      StudioFailure.StoredRecoveryRejected({ problem }),
    Unavailable: ({ problem }) =>
      StudioFailure.RecoveryUnavailable({ problem }),
  });
}

function recoverableChanged(before: State, after: State): boolean {
  return (
    before.present !== after.present ||
    (before.present !== before.saved) !== (after.present !== after.saved) ||
    before.file !== after.file ||
    before.activeDiagram !== after.activeDiagram
  );
}

function resultChanged(before: State, after: State): boolean {
  return (
    before.present !== after.present ||
    before.past !== after.past ||
    before.future !== after.future ||
    before.saved !== after.saved ||
    before.file !== after.file
  );
}
