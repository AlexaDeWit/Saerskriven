import { joinedHistory } from './joined-history.js';
import { initialState } from './state.js';
import { placeholderModel, sampleModel } from './store.fixtures.js';
import type { Beginning, SyncedState } from './sync.js';

const state = (
  ask: string | undefined,
  over: Partial<SyncedState> = {},
): SyncedState => ({
  ...initialState(sampleModel),
  opensAnother: false,
  saves: false,
  begins:
    ask === undefined
      ? undefined
      : ({ ask, savedUnknown: true } satisfies Beginning),
  ...over,
});

const [first, second, third] = ['first', 'second', 'third'].map((title) => ({
  ...sampleModel,
  metadata: { ...sampleModel.metadata, title },
}));

describe('joinedHistory', () => {
  it('goes back through each ask another tab knows, oldest step first', () => {
    const joined = joinedHistory(
      state('later', { past: [third] }),
      new Map([
        ['later', state('earlier', { past: [second] })],
        ['earlier', state(undefined, { past: [first], saved: first })],
      ]),
    );

    expect(joined.past).toEqual([first, second, third]);
    expect(joined.begins).toBeUndefined();
    expect(joined.saved).toBe(first);
  });

  it('leaves a history that begins at an ask no tab knows where it is', () => {
    const later = state('unknown', { past: [third] });

    expect(joinedHistory(later, new Map([['other', state(undefined)]]))).toBe(
      later,
    );
  });

  it('ends where two asks know only each other', () => {
    const joined = joinedHistory(
      state('one', { past: [third] }),
      new Map([
        ['one', state('two', { past: [second] })],
        ['two', state('one', { past: [first] })],
      ]),
    );

    expect(joined.past).toEqual([first, second, third]);
  });

  it('keeps the saved point a later save settled, and the steps left to redo where no step was taken', () => {
    const joined = joinedHistory(
      state('later', {
        saved: placeholderModel,
        begins: { ask: 'later', savedUnknown: false },
      }),
      new Map([
        ['later', state(undefined, { future: [second], saved: first })],
      ]),
    );

    expect(joined.saved).toBe(placeholderModel);
    expect(joined.future).toEqual([second]);
  });
});
