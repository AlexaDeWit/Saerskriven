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

  it('carries an answer only to the tab that asked', () => {
    const asking = fakeChannel();
    const answering = fakeChannel();
    const silent = fakeChannel();
    const answers: SyncedState[] = [];
    const followed: SyncedState[] = [];
    const late = channelStoreSync(() => asking.channel);
    late.watch((state) => {
      followed.push(state);
    });
    const stop = late.ask((state) => {
      answers.push(state);
    });
    channelStoreSync(() => answering.channel).answer(() => synced);
    channelStoreSync(() => silent.channel).answer(() => undefined);

    const [ask] = asking.posted;
    answering.deliver(ask);
    silent.deliver(ask);
    expect(silent.posted).toEqual([]);
    expect(answering.posted).toHaveLength(1);
    const [answer] = answering.posted;
    asking.deliver({ ...Object(answer), ask: 'another tab' });
    expect(answers).toEqual([]);
    asking.deliver(answer);
    expect(answers).toEqual([synced]);
    stop();
    asking.deliver(answer);

    expect(answers).toEqual([synced]);
    expect(followed).toEqual([]);
  });

  it('does nothing where the platform has no channel', () => {
    const sync = channelStoreSync(() => undefined);

    expect(() => {
      sync.publish(synced);
      sync.watch(() => undefined)();
      sync.ask(() => undefined)();
      sync.answer(() => synced)();
    }).not.toThrow();
  });
});
