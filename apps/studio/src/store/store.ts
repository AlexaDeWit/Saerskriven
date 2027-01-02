import type { Model } from '@saerskriven/model';
import { Result } from 'effect';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { activeLocale } from '../messages/locale.js';
import { Action } from './actions.js';
import { developmentModel } from './development-model.js';
import { reduce } from './reducer.js';
import { showingPlaceholder } from './selectors.js';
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

const asksRemembered = 8;

const sameModel: ChangeKind = { opensAnother: false, saves: false };

/**
 * Creates a store that restores and replaces one recovery snapshot and
 * publishes every changed result to the other tabs. A followed result is
 * theirs already, so following neither writes nor publishes. `joinOtherTabs`
 * asks the tabs already open for the steps taken before this one opened, and
 * answers a tab opened later. Every tab joins those steps itself, to its own
 * history and to each change that lacks them, so an answer changes no model. A
 * start that restores raises `mark`, and one that finds it raised opens
 * `fallback` and leaves the snapshot alone.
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
  let unsavedBefore = false;

  const held = (change = sameModel): SyncedState => ({
    ...syncedState(modelStore.getState()),
    ...change,
    begins,
  });

  const opensAnother = (): void => {
    known.clear();
    begins = undefined;
    unsavedBefore = false;
  };

  const remember = (ask: string, state: SyncedState): void => {
    if (known.has(ask)) {
      return;
    }
    known.set(ask, state);
    for (const oldest of [...known.keys()].slice(0, -asksRemembered)) {
      known.delete(oldest);
    }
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
    unsavedBefore = false;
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
    const written = settled(before, reduced, action, stored);
    const leaves =
      unsavedBefore &&
      written.sitting === before.sitting &&
      written.present !== before.present;
    const next = leaves ? { ...written, saved: { ...written.saved } } : written;
    unsavedBefore &&= !leaves;
    modelStore.setState(next, true);
    if (next.sitting !== before.sitting) {
      opensAnother();
    } else if (begins !== undefined && next.saved !== before.saved) {
      begins = { ...begins, savedUnknown: false };
    }
    if (resultChanged(before, next)) {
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
    if (showingPlaceholder(modelStore.getState())) {
      return undefined;
    }
    const state = held();
    remember(ask, state);
    return state;
  };

  const answered = (ask: string, theirs: SyncedState): void => {
    remember(ask, theirs);
    if (begins?.ask !== ask) {
      return;
    }
    const starts = !hasSteps(modelStore.getState());
    const {
      past,
      future,
      saved,
      begins: earlier,
    } = joinedHistory(held(), known);
    modelStore.setState(
      reduce(
        modelStore.getState(),
        Action.Joined({ history: { past, future, saved } }),
      ),
      true,
    );
    begins = earlier;
    unsavedBefore =
      starts &&
      past.at(-1) === theirs.present &&
      theirs.saved !== theirs.present;
  };

  const joinOtherTabs = (): (() => void) => {
    const stop = sync.heed({ asked, answered });
    const state = modelStore.getState();
    if (asking === undefined) {
      asking = crypto.getRandomValues(new Uint32Array(2)).join('-');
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
