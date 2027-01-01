import { noop } from '../ui/ui.fixtures.js';
import { studioBuildId } from '../version.js';
import { FileLifecycle, initialState } from './state.js';
import { nativeSource, sampleModel } from './store.fixtures.js';
import { channelStoreSync, type SyncedState } from './sync.js';

const synced: SyncedState = {
  ...initialState(sampleModel),
  file: FileLifecycle.Opened({
    name: 'model.yaml',
    source: nativeSource,
  }),
  recoveryCurrent: true,
  opensAnother: false,
  saves: false,
};

function fakeChannel() {
  const posted: unknown[] = [];
  const target = new EventTarget();
  return {
    posted,
    channel: {
      postMessage: (message: unknown) => {
        posted.push(message);
      },
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
    },
    deliver: (data: unknown) => {
      target.dispatchEvent(new MessageEvent('message', { data }));
    },
  };
}

describe('the tab sync', () => {
  it('publishes the result under this build and follows only the same build back', () => {
    const fake = fakeChannel();
    const sync = channelStoreSync(() => fake.channel);
    const followed: SyncedState[] = [];
    const stop = sync.watch((state) => {
      followed.push(state);
    });

    sync.publish(synced);
    expect(fake.posted).toEqual([
      { version: 2, build: studioBuildId, kind: 'change', state: synced },
    ]);

    fake.deliver(fake.posted[0]);
    fake.deliver({ version: 1, build: studioBuildId, state: synced });
    fake.deliver({
      version: 2,
      build: 'another deploy',
      kind: 'change',
      state: synced,
    });
    fake.deliver('not an envelope');
    stop();
    fake.deliver(fake.posted[0]);

    expect(followed).toEqual([synced]);
  });

  it('answers an ask with what the tab holds, and not at all where it holds nothing', () => {
    const asking = fakeChannel();
    const answering = fakeChannel();
    const silent = fakeChannel();
    const answers: unknown[] = [];
    const followed: SyncedState[] = [];
    const late = channelStoreSync(() => asking.channel);
    late.watch((state) => {
      followed.push(state);
    });
    const stop = late.heed({
      asked: () => undefined,
      answered: (ask, state) => {
        answers.push([ask, state]);
      },
    });
    late.ask('late');
    channelStoreSync(() => answering.channel).heed({
      asked: (ask) => (ask === 'late' ? synced : undefined),
      answered: noop,
    });
    channelStoreSync(() => silent.channel).heed({
      asked: () => undefined,
      answered: noop,
    });

    const [ask] = asking.posted;
    answering.deliver(ask);
    silent.deliver(ask);
    expect(silent.posted).toEqual([]);
    expect(answering.posted).toHaveLength(1);
    asking.deliver(answering.posted[0]);
    stop();
    asking.deliver(answering.posted[0]);

    expect(answers).toEqual([['late', synced]]);
    expect(followed).toEqual([]);
  });

  it('does nothing where the platform has no channel', () => {
    const sync = channelStoreSync(() => undefined);

    expect(() => {
      sync.publish(synced);
      sync.watch(() => undefined)();
      sync.ask('late');
      sync.heed({ asked: () => synced, answered: noop })();
    }).not.toThrow();
  });
});
