import { restoresAlike } from './recovery-storage.js';
import type { SyncedState } from './sync.js';

/**
 * `later` with the steps taken before it, where `known` holds them. A history
 * that `begins` at an ask goes back only to the state its tab opened on, and
 * `known` holds, by ask, the state another tab was in when it heard it. That
 * state can begin at an earlier ask, so the join goes on from it. Its model is a
 * step of its own where it is not the one the later tab opened on, and its redo
 * steps stay where it is and `later` has taken no step, as where it only saved.
 * Its saved point counts only where it is that model too, since otherwise the
 * file may hold what another model was saved as. Where it is not, and holds
 * unsaved work, going back to where `later` started is not being saved either,
 * once `later` has taken a step, since that work is then stored nowhere else.
 */
export function joinedHistory(
  later: SyncedState,
  known: ReadonlyMap<string, SyncedState>,
): SyncedState {
  const joined = new Set<string>();
  let state = later;
  for (;;) {
    const { begins } = state;
    const before =
      begins === undefined || joined.has(begins.ask)
        ? undefined
        : known.get(begins.ask);
    if (begins === undefined || before === undefined) {
      return state;
    }
    joined.add(begins.ask);
    const start = state.past[0] ?? state.present;
    const meets = restoresAlike(before.present, start);
    const savedUnknown = begins.savedUnknown && meets;
    state = {
      ...state,
      past: [...before.past, ...(meets ? [] : [before.present]), ...state.past],
      future: meets && !hasSteps(state) ? before.future : state.future,
      saved: savedUnknown
        ? before.saved === before.present
          ? start
          : before.saved
        : !meets &&
            hasSteps(state) &&
            state.saved === start &&
            before.saved !== before.present
          ? { ...start }
          : state.saved,
      begins: before.begins && {
        ask: before.begins.ask,
        savedUnknown: savedUnknown && before.begins.savedUnknown,
      },
    };
  }
}

/** Whether `state` has a step to undo or redo. */
export function hasSteps({
  past,
  future,
}: Pick<SyncedState, 'past' | 'future'>): boolean {
  return past.length > 0 || future.length > 0;
}
