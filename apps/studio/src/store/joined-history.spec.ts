import { joinedHistory } from './joined-history.js';
import { initialState } from './state.js';
import {
  placeholderModel,
  sampleModel,
  secondThreat,
} from './store.fixtures.js';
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
      state('later', { past: [third], present: placeholderModel }),
      new Map([
        ['later', state('earlier', { past: [second], present: third })],
        [
          'earlier',
          state(undefined, { past: [first], present: second, saved: first }),
        ],
      ]),
    );

    expect(joined.past).toEqual([first, second, third]);
    expect(joined.present).toBe(placeholderModel);
    expect(joined.begins).toBeUndefined();
    expect(joined.saved).toBe(first);
  });

  it("keeps the other tab's model as a step where the later one opened on another, and redoes none of its steps", () => {
    const joined = joinedHistory(
      state('later', { present: third }),
      new Map([
        [
          'later',
          state(undefined, {
            past: [first],
            present: second,
            future: [sampleModel],
          }),
        ],
      ]),
    );

    expect(joined.past).toEqual([first, second]);
    expect(joined.present).toBe(third);
    expect(joined.future).toEqual([]);
  });

  it('reads the model the later tab opened on as saved where the other tab had it saved', () => {
    const joined = joinedHistory(
      state('later', { past: [structuredClone(second)], present: third }),
      new Map([
        ['later', state(undefined, { present: second, saved: second })],
      ]),
    );

    expect(joined.saved).toBe(joined.past[0]);
  });

  it('takes no saved point across a model the later tab did not open on', () => {
    const own = { ...third };
    const joined = joinedHistory(
      state('later', { present: third, saved: own }),
      new Map([
        ['later', state('earlier', { present: second, past: [] })],
        ['earlier', state(undefined, { present: second, saved: first })],
      ]),
    );

    expect(joined.past).toEqual([second]);
    expect(joined.saved).toBe(own);
  });

  it('meets where the later tab opened on a restored copy, its threats in another order', () => {
    const [one] = sampleModel.threats;
    const two = { ...one, id: secondThreat, number: 2 };
    const unordered = {
      ...sampleModel,
      threats: [two, one],
      lastIssuedThreatNumber: 2,
    };
    const restored = structuredClone({ ...unordered, threats: [one, two] });

    const joined = joinedHistory(
      state('later', { present: restored }),
      new Map([['later', state(undefined, { present: unordered })]]),
    );

    expect(joined.past).toEqual([]);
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
        ['one', state('two', { past: [second], present: third })],
        ['two', state('one', { past: [first], present: second })],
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
