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
import { hasSteps, joinedHistory } from './joined-history.js';
import {
  browserStoreSync,
  type Beginning,
  type StoreSync,
  type SyncedState,
} from './sync.js';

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
 * asks the tabs already open for the steps taken before this one opened, and
 * answers a tab opened later. Every tab joins those steps itself, to its own
 * state and to each change that lacks them, so a tab that answers late changes
 * no model. It asks nothing where the start left a stored snapshot unread,
 * since the model those tabs hold is that snapshot's. A start that restores
 * raises `mark`, and one that finds it raised opens `fallback` and leaves the
 * snapshot alone.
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
  const known = new Map<string, SyncedState>();
  let asking: string | undefined;
  let begins: Beginning | undefined;
  let asStarted = true;

  const held = (change = sameModel): SyncedState => ({
    ...syncedState(modelStore.getState()),
    ...change,
    begins,
  });

  const opensAnother = (): void => {
    known.clear();
    begins = undefined;
  };

  const follow = (theirs: SyncedState): void => {
    if (theirs.opensAnother) {
      opensAnother();
    }
    const state = joinedHistory(theirs, known);
    modelStore.setState(
      reduce(modelStore.getState(), Action.Followed({ state })),
      true,
    );
    begins = state.begins;
    asStarted = false;
  };

  const dispatch = (
    action: Action,
  ): Result.Result<void, RecoveryStorageFailure> => {
    if (action._tag === 'Followed') {
      follow(action.state);
      return Result.succeed(undefined);
    }
    const before = modelStore.getState();
    const reduced = reduce(before, action);
    const stored = !recoverableChanged(before, reduced)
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
    if (next.sitting !== before.sitting) {
      opensAnother();
    } else if (begins !== undefined && next.saved !== before.saved) {
      begins = { ...begins, savedUnknown: false };
    }
    if (resultChanged(before, next)) {
      asStarted = false;
      sync.publish(
        held({
          opensAnother: next.sitting !== before.sitting,
          saves: action._tag === 'Saved',
        }),
      );
    }
    return stored ?? Result.succeed(undefined);
  };

  const asked = (ask: string): SyncedState | undefined => {
    const state = held();
    if (!hasSteps(state)) {
      return undefined;
    }
    if (!known.has(ask)) {
      known.set(ask, state);
    }
    return state;
  };

  const answered = (ask: string, theirs: SyncedState): void => {
    if (begins?.ask !== ask) {
      return;
    }
    if (asStarted) {
      follow(theirs);
      return;
    }
    known.set(ask, theirs);
    follow(held());
  };

  const joinOtherTabs = (): (() => void) => {
    const stop = sync.heed({ asked, answered });
    const state = modelStore.getState();
    if (asking === undefined && !state.recoveryUnread) {
      asking = crypto.randomUUID();
      begins = { ask: asking, savedUnknown: state.present !== state.saved };
      sync.ask(asking);
    }
    return stop;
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
