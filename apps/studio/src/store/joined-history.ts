import type { SyncedState } from './sync.js';

/**
 * `later` with the steps taken before it, where `known` holds them. A history
 * that `begins` at an ask goes back only to the state its tab opened on, and
 * `known` holds, by ask, the state another tab was in when it heard it. That
 * state can begin at an earlier ask, so the join goes on from it. Its redo
 * steps stay where `later` has taken no step, as where it only saved.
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
    state = {
      ...state,
      past: [...before.past, ...state.past],
      future: hasSteps(state) ? state.future : before.future,
      saved: begins.savedUnknown ? before.saved : state.saved,
      begins: before.begins && {
        ask: before.begins.ask,
        savedUnknown: begins.savedUnknown && before.begins.savedUnknown,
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
