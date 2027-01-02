import type { Element, Model } from '@saerskriven/model';
import { Result } from 'effect';
import { Action } from './actions.js';
import { reduce } from './reducer.js';
import {
  recoverySnapshot,
  recoverySnapshotSchema,
  RecoveryProblem,
  RecoveryStorageFailure,
  type RecoverySnapshot,
  type RecoveryStorage,
} from './recovery-storage.js';
import { holdsUnsavedWork, isDirty, needsCloseGuard } from './selectors.js';
import { FileLifecycle, initialState, type State } from './state.js';
import {
  foreignSource,
  nativeSource,
  placeholderModel,
  sampleModel,
} from './store.fixtures.js';
import { createModelStore } from './store.js';
import { channelStoreSync } from './sync.js';

const actorOf = (model: Model): Extract<Element, { kind: 'actor' }> => {
  const actor = model.elements.find((element) => element.kind === 'actor');
  if (actor === undefined) {
    throw new Error('The model holds no actor.');
  }
  return actor;
};

const actorName = (model: Model): string => actorOf(model).name;

const unread: Partial<RecoveryStorage> = {
  load: () =>
    Result.fail(
      RecoveryStorageFailure.Rejected({
        problem: RecoveryProblem.Thrown({ reason: 'Not read.' }),
      }),
    ),
};

const unavailable = () =>
  Result.fail(
    RecoveryStorageFailure.Unavailable({
      problem: RecoveryProblem.Thrown({ reason: 'Blocked.' }),
    }),
  );

const blocked: RecoveryStorage = {
  load: unavailable,
  replace: unavailable,
  clear: unavailable,
};

function editedAndUndone(
  tab: { readonly rename: (to: string) => void; readonly undo: () => void },
  settle: () => void,
): void {
  settle();
  tab.rename('Untitled, edited');
  settle();
  tab.undo();
}

function browser() {
  let stored: RecoverySnapshot | undefined;
  const listeners = new Map<string, EventTarget>();
  const queue: { readonly to: string; readonly data: unknown }[] = [];
  const frozen = new Set<string>();
  const storage: RecoveryStorage = {
    load: () => Result.succeed(stored),
    replace: (snapshot) => {
      stored = recoverySnapshotSchema.parse(structuredClone(snapshot));
      return Result.succeed(undefined);
    },
    clear: () => {
      stored = undefined;
      return Result.succeed(undefined);
    },
  };

  const settle = (): void => {
    for (;;) {
      const next = queue.findIndex(({ to }) => !frozen.has(to));
      if (next === -1) {
        return;
      }
      const [{ to, data }] = queue.splice(next, 1);
      listeners.get(to)?.dispatchEvent(new MessageEvent('message', { data }));
    }
  };

  const open = (name: string, over: Partial<RecoveryStorage> = {}) => {
    const target = new EventTarget();
    const sync = channelStoreSync(() => ({
      postMessage: (message: unknown) => {
        for (const to of listeners.keys()) {
          if (to !== name) {
            queue.push({ to, data: structuredClone(message) });
          }
        }
      },
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
    }));
    const { modelStore, dispatch, joinOtherTabs } = createModelStore(
      { ...storage, ...over },
      sync,
      placeholderModel,
    );
    listeners.set(name, target);
    sync.watch((state) => {
      dispatch(Action.Followed({ state }));
    });
    joinOtherTabs()();
    joinOtherTabs();
    return {
      dispatch,
      state: (): State => modelStore.getState(),
      rename: (to: string): void => {
        const { id } = actorOf(modelStore.getState().present);
        dispatch(Action.RenameElement({ elementId: id, name: to }));
      },
      undo: (): void => {
        dispatch(Action.Undo());
        settle();
      },
    };
  };
  return {
    open,
    settle,
    store: (present: Model): void => {
      storage.replace(recoverySnapshot(present, true, FileLifecycle.NoFile()));
    },
    close: (name: string): void => {
      listeners.delete(name);
    },
    freeze: frozen.add.bind(frozen),
    thaw: frozen.delete.bind(frozen),
  };
}

const historyOf = ({ past, present, future }: State) => ({
  past: past.map(actorName),
  present: actorName(present),
  future: future.map(actorName),
});

const named = (name: string): Model =>
  reduce(
    initialState(sampleModel),
    Action.RenameElement({ elementId: actorOf(sampleModel).id, name }),
  ).present;

const opened = Action.Opened({
  model: sampleModel,
  name: 'model.yaml',
  source: nativeSource,
  divergences: [],
});

describe('a tab opened beside others', () => {
  it('holds the steps the others took, and undoes them in every tab', () => {
    const { open, settle } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    first.rename('Two');
    first.undo();

    const late = open('late');
    settle();

    expect(historyOf(late.state())).toEqual(historyOf(first.state()));
    expect(late.state().future).toHaveLength(1);
    expect(isDirty(late.state())).toBe(true);
    expect(late.state().file).toMatchObject({ name: 'model.yaml' });
    late.undo();
    expect(actorName(first.state().present)).toBe(actorName(sampleModel));
    expect(isDirty(first.state())).toBe(false);
    expect(isDirty(late.state())).toBe(false);
  });

  it('leaves the first tab its own earlier steps after an edit in the later one', () => {
    const { open, settle } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    const late = open('late');
    settle();

    late.rename('Two');
    settle();
    first.undo();
    first.undo();

    expect(actorName(first.state().present)).toBe(actorName(sampleModel));
    expect(historyOf(late.state())).toEqual(historyOf(first.state()));
  });

  it('puts an edit made before the answers arrive after the steps they hold, in every tab', () => {
    const { open, settle } = browser();
    const tabs = [open('first'), open('second')];
    tabs[0].dispatch(opened);
    tabs[0].rename('One');
    settle();
    tabs[1].rename('Two');
    settle();

    const late = open('late');
    late.rename('Three');
    late.rename('Four');
    late.undo();

    const expected = {
      past: [actorName(sampleModel), 'One', 'Two'],
      present: 'Three',
      future: ['Four'],
    };
    for (const tab of [...tabs, late]) {
      expect(historyOf(tab.state())).toEqual(expected);
      expect(isDirty(tab.state())).toBe(true);
    }
    tabs[0].undo();
    tabs[1].undo();
    late.undo();
    for (const tab of [...tabs, late]) {
      expect(actorName(tab.state().present)).toBe(actorName(sampleModel));
      expect(isDirty(tab.state())).toBe(false);
    }
  });

  it('keeps the steps left to redo, and the saved point, where it only saved before the answer', () => {
    const { open, settle } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    first.rename('Two');
    first.undo();

    const late = open('late');
    late.dispatch(
      Action.Saved({
        model: late.state().present,
        name: 'copy.yaml',
        source: nativeSource,
      }),
    );
    settle();

    for (const tab of [first, late]) {
      expect(historyOf(tab.state())).toEqual({
        past: [actorName(sampleModel)],
        present: 'One',
        future: ['Two'],
      });
      expect(isDirty(tab.state())).toBe(false);
      expect(tab.state().file).toMatchObject({ name: 'copy.yaml' });
    }
  });

  it('takes the answer of a tab that was suspended, and none once it has opened another model', () => {
    const { open, settle, freeze, thaw } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    settle();
    freeze('first');
    const late = open('late');
    late.rename('Two');
    settle();
    expect(late.state().past).toHaveLength(1);
    thaw('first');
    settle();
    expect(late.state().past).toHaveLength(2);
    expect(historyOf(first.state())).toEqual(historyOf(late.state()));

    freeze('first');
    freeze('late');
    const last = open('last');
    last.dispatch(opened);
    thaw('first');
    thaw('late');
    settle();
    for (const tab of [first, late, last]) {
      expect(historyOf(tab.state())).toEqual({
        past: [],
        present: actorName(sampleModel),
        future: [],
      });
    }
  });

  it('keeps what the first tab did since, where the later one hears its answer last', () => {
    const { open, settle, freeze, thaw } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    freeze('first');
    const late = open('late');
    late.rename('Two');
    freeze('late');
    thaw('first');
    settle();

    expect(historyOf(first.state()).past).toEqual([
      actorName(sampleModel),
      'One',
    ]);
    first.rename('Three');
    thaw('late');
    settle();

    for (const tab of [first, late]) {
      expect(historyOf(tab.state())).toEqual({
        past: [actorName(sampleModel), 'One', 'Two'],
        present: 'Three',
        future: [],
      });
    }
  });

  it('gives a third tab the whole history, whether it opened before or after the second was answered', () => {
    const { open, settle, freeze, thaw } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    freeze('first');
    const second = open('second');
    second.rename('Two');
    settle();
    const third = open('third');
    settle();
    expect(historyOf(third.state())).toEqual(historyOf(second.state()));
    third.rename('Three');
    settle();
    thaw('first');
    settle();
    second.rename('Four');
    settle();

    for (const tab of [first, second, third]) {
      expect(historyOf(tab.state())).toEqual({
        past: [actorName(sampleModel), 'One', 'Two', 'Three'],
        present: 'Four',
        future: [],
      });
    }
  });

  it('shares one history where the later tab was closed before the first heard it', () => {
    const { open, settle, freeze, thaw, close } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    freeze('first');
    open('late').rename('Two');
    close('late');
    thaw('first');
    settle();

    first.undo();
    first.undo();

    expect(actorName(first.state().present)).toBe(actorName(sampleModel));
    expect(isDirty(first.state())).toBe(false);
  });

  it.each(['a save', 'a conversion'])(
    'never reads the model the file held before %s as saved, where the answer comes after',
    (made) => {
      const { open, settle, freeze, thaw } = browser();
      const first = open('first');
      first.dispatch(
        Action.Opened({
          model: sampleModel,
          name: 'model.json',
          source: foreignSource,
          divergences: [],
        }),
      );
      first.rename('One');
      freeze('first');
      const late = open('late');
      late.rename('Two');
      late.dispatch(
        made === 'a save'
          ? Action.Saved({
              model: late.state().present,
              name: 'model.yaml',
              source: nativeSource,
            })
          : Action.Converted({ name: 'other.yaml' }),
      );
      late.undo();
      late.rename('Three');
      thaw('first');
      settle();

      for (const tab of [first, late]) {
        tab.undo();
        tab.undo();
        expect(actorName(tab.state().present)).toBe(actorName(sampleModel));
        expect(isDirty(tab.state())).toBe(true);
        tab.dispatch(Action.Redo());
        tab.dispatch(Action.Redo());
        settle();
      }
    },
  );

  it('keeps the model it restored where another tab holds an older one, which is a step before it', () => {
    const { open, settle, store } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    store(named('Elsewhere'));

    const late = open('late');
    settle();

    expect(historyOf(late.state())).toEqual({
      past: [actorName(sampleModel), 'One'],
      present: 'Elsewhere',
      future: [],
    });
    late.undo();
    late.undo();
    expect(actorName(late.state().present)).toBe(actorName(sampleModel));
    expect(isDirty(late.state())).toBe(true);
    late.dispatch(Action.Redo());
    late.dispatch(Action.Redo());
    late.rename('Two');
    settle();
    expect(historyOf(first.state())).toEqual(historyOf(late.state()));
    expect(historyOf(first.state()).past).toContain('Elsewhere');
  });

  it('leaves the model and a notice shown where an answer arrives after them', () => {
    const { open, settle } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    const late = open('late');
    late.dispatch(Action.OpenRefused({ reason: 'No.' }));
    const shown = late.state();
    settle();

    expect(late.state().past).toHaveLength(1);
    expect(late.state().present).toBe(shown.present);
    expect(late.state().lastFailure).toBe(shown.lastFailure);
  });

  it('joins a change that begins at an ask it heard before it had a step of its own', () => {
    const { open, settle, freeze, thaw } = browser();
    const first = open('first');
    first.dispatch(opened);
    first.rename('One');
    const second = open('second');
    const third = open('third');
    freeze('third');
    settle();
    third.rename('Two');
    settle();

    expect(historyOf(second.state()).past).toEqual([
      actorName(sampleModel),
      'One',
    ]);
    thaw('third');
    settle();
    expect(historyOf(third.state())).toEqual(historyOf(first.state()));
  });

  it('answers a later tab where no tab answered it', () => {
    const { open, settle } = browser();
    const first = open('first');
    first.rename('One');
    settle();

    expect(historyOf(open('late').state()).past).toEqual([]);
    const later = open('later');
    settle();

    expect(historyOf(later.state())).toEqual(historyOf(first.state()));
  });

  describe('whose start could not read the stored session', () => {
    it('keeps its own model, and undoes back to the work the others hold, which reads as unsaved there', () => {
      const { open, settle } = browser();
      const first = open('first');
      first.dispatch(opened);
      first.rename('One');

      const late = open('late', unread);
      settle();

      expect(late.state().present).toBe(placeholderModel);
      expect(late.state().lastFailure?._tag).toBe('StoredRecoveryRejected');
      expect(isDirty(late.state())).toBe(false);
      expect(holdsUnsavedWork(late.state())).toBe(true);
      expect(historyOf(late.state()).past).toEqual([
        actorName(sampleModel),
        'One',
      ]);
      late.undo();
      expect(actorName(first.state().present)).toBe('One');
      expect(isDirty(first.state())).toBe(true);
    });

    it.each(['after', 'before'])(
      'leaves every tab a way back to that work once it is edited, where the edit comes %s the answer',
      (when) => {
        const { open, settle, freeze, thaw } = browser();
        const first = open('first');
        first.dispatch(opened);
        first.rename('One');
        settle();

        if (when === 'before') {
          freeze('first');
        }
        const late = open('late', unread);
        settle();
        late.rename('Untitled, edited');
        settle();
        thaw('first');
        settle();

        for (const tab of [first, late]) {
          expect(actorName(tab.state().present)).toBe('Untitled, edited');
          expect(historyOf(tab.state())).toEqual(historyOf(first.state()));
        }
        first.undo();
        for (const tab of [first, late]) {
          expect(actorName(tab.state().present)).toBe(
            actorName(placeholderModel),
          );
          expect(holdsUnsavedWork(tab.state())).toBe(true);
        }
        first.undo();
        for (const tab of [first, late]) {
          expect(actorName(tab.state().present)).toBe('One');
          expect(isDirty(tab.state())).toBe(true);
        }
      },
    );

    it('leaves a way back to a model the other tab had taken no step on', () => {
      const { open, settle } = browser();
      const first = open('first');
      first.dispatch(opened);
      const late = open('late', unread);
      settle();

      late.rename('Untitled, edited');
      settle();
      first.undo();
      first.undo();

      expect(first.state().present).toEqual(sampleModel);
      expect(late.state().present).toEqual(sampleModel);
    });

    it('keeps the work a step back unsaved for the next such tab too', () => {
      const { open, settle, close } = browser();
      const first = open('first');
      first.dispatch(opened);
      first.rename('One');
      editedAndUndone(open('late', unread), settle);
      close('late');

      const next = open('next', unread);
      settle();
      expect(isDirty(next.state())).toBe(false);
      editedAndUndone(next, settle);

      for (const tab of [first, next]) {
        expect(historyOf(tab.state()).past).toEqual([
          actorName(sampleModel),
          'One',
        ]);
        expect(holdsUnsavedWork(tab.state())).toBe(true);
      }
    });

    it.each(['before', 'after'])(
      'asks before every tab closes with the work in no storage, where the edit comes %s the answer',
      (when) => {
        const { open, settle, freeze, thaw } = browser();
        const first = open('first', blocked);
        first.dispatch(opened);
        first.rename('One');
        const late = open('late', blocked);
        editedAndUndone(late, settle);
        if (when === 'before') {
          freeze('first');
          freeze('late');
        }
        const next = open('next', blocked);
        editedAndUndone(next, settle);
        thaw('first');
        thaw('late');
        settle();

        for (const tab of [first, late, next]) {
          expect(historyOf(tab.state()).past).toContain('One');
          expect(needsCloseGuard(tab.state())).toBe(true);
        }
      },
    );

    it('answers with the work it was told of, and with nothing of its own, until it is edited', () => {
      const { open, settle, freeze, thaw } = browser();
      const first = open('first');
      first.dispatch(opened);
      first.rename('One');
      first.rename('Two');
      first.undo();
      const idle = open('idle', unread);
      settle();

      freeze('first');
      const late = open('late', unread);
      const restored = open('restored');
      settle();

      expect(historyOf(restored.state())).toEqual(historyOf(first.state()));
      expect(isDirty(restored.state())).toBe(true);
      editedAndUndone(late, settle);
      thaw('first');
      settle();
      for (const tab of [first, idle, late, restored]) {
        expect(historyOf(tab.state())).toEqual(historyOf(late.state()));
        expect(isDirty(tab.state())).toBe(true);
      }
    });

    it('answers nothing where no tab has answered it', () => {
      const { open, settle } = browser();
      open('idle', unread);
      const late = open('late');
      late.rename('One');
      settle();

      expect(late.state().past).toHaveLength(1);
      expect(isDirty(late.state())).toBe(true);
    });

    it('still counts the work a step back where the steps before it are heard of last', () => {
      const { open, settle, freeze, thaw } = browser();
      const first = open('first');
      first.dispatch(opened);
      first.rename('One');
      freeze('first');
      const second = open('second');
      second.rename('Two');
      const late = open('late', unread);
      settle();
      thaw('first');
      settle();
      editedAndUndone(late, settle);

      for (const tab of [first, second, late]) {
        expect(historyOf(tab.state()).past).toEqual([
          actorName(sampleModel),
          'One',
          'Two',
        ]);
        expect(isDirty(tab.state())).toBe(true);
      }
    });

    it.each([unread, {}])(
      'tells a tab that starts next of the work, though it was stored before the other tabs were heard',
      (start) => {
        const { open, settle, freeze, thaw } = browser();
        const first = open('first');
        first.dispatch(opened);
        first.rename('One');
        freeze('first');
        const late = open('late', unread);
        editedAndUndone(late, settle);
        expect(isDirty(late.state())).toBe(false);
        thaw('first');
        settle();
        const next = open('next', start);
        settle();
        editedAndUndone(next, settle);

        for (const tab of [first, late, next]) {
          expect(historyOf(tab.state()).past).toContain('One');
          expect(isDirty(tab.state())).toBe(true);
        }
      },
    );

    it('counts that work where the tab that told of its own steps first had not heard of it either', () => {
      const { open, settle, freeze, thaw } = browser();
      const first = open('first');
      first.dispatch(opened);
      first.rename('One');
      freeze('first');
      const late = open('late', unread);
      editedAndUndone(late, settle);
      const next = open('next', unread);
      settle();
      thaw('first');
      settle();
      editedAndUndone(next, settle);

      for (const tab of [first, late, next]) {
        expect(historyOf(tab.state()).past).toContain('One');
        expect(isDirty(tab.state())).toBe(true);
      }
    });

    it('leaves the other tabs as they are where a file fails to open in it', () => {
      const { open, settle } = browser();
      const first = open('first');
      first.dispatch(opened);
      first.rename('One');
      const late = open('late', unread);
      settle();

      late.dispatch(Action.OpenRefused({ reason: 'No.' }));
      late.dispatch(Action.RecentFileGone({ name: 'gone.yaml' }));
      settle();

      expect(actorName(first.state().present)).toBe('One');
      expect(first.state().file).toMatchObject({ name: 'model.yaml' });
      expect(holdsUnsavedWork(late.state())).toBe(true);
      const next = open('next');
      expect(actorName(next.state().present)).toBe('One');
    });

    it.each(['before', 'after'])(
      'reads its own model as saved once it is, where the save comes %s the answer',
      (when) => {
        const { open, settle } = browser();
        const first = open('first');
        first.dispatch(opened);
        first.rename('One');
        const late = open('late', unread);
        if (when === 'after') {
          settle();
        }
        late.dispatch(
          Action.Saved({
            model: late.state().present,
            name: 'untitled.yaml',
            source: nativeSource,
          }),
        );
        late.rename('Two');
        settle();
        late.undo();

        for (const tab of [first, late]) {
          expect(historyOf(tab.state()).past).toContain('One');
          expect(isDirty(tab.state())).toBe(false);
        }
      },
    );

    it('opens another model clean', () => {
      const { open, settle } = browser();
      const first = open('first');
      first.dispatch(opened);
      first.rename('One');
      const late = open('late', unread);
      settle();

      late.dispatch(opened);
      settle();

      for (const tab of [first, late]) {
        expect(isDirty(tab.state())).toBe(false);
        expect(tab.state().past).toEqual([]);
      }
    });
  });

  it('takes no step from a tab on the model a new session starts on', () => {
    const { open, settle } = browser();
    open('first');
    const late = open('late', unread);
    settle();

    expect(late.state().past).toEqual([]);
  });
});
