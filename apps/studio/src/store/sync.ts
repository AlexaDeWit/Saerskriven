import { z } from 'zod';
import { studioBuildId } from '../version.js';
import type { State } from './state.js';

const syncVersion = 2;

const syncChannelName = 'saerskriven:studio:sync';

/**
 * The result of a change, which is what one tab shows the others: the model,
 * both stacks, the saved point, the file, and whether the recovery storage
 * holds it. `opensAnother` says that the change put another model in place of
 * the one shown, as Open and New model do, where a save under a new name does
 * not, and `saves` that it wrote the model to a file. Selection and an open
 * field stay with the tab that made them.
 */
export type SyncedState = Pick<
  State,
  'present' | 'past' | 'future' | 'saved' | 'file' | 'recoveryCurrent'
> & { readonly opensAnother: boolean; readonly saves: boolean };

/**
 * Carries synced state between the tabs of one origin. `publish` sends this
 * tab's result to every other tab and `watch` receives theirs, never this
 * tab's own. `ask` asks every other tab for the state it holds and hears each
 * answer, and `answer` answers the others with what `held` returns, or not at
 * all where it returns nothing. The last three return the function that stops
 * them.
 */
export type StoreSync = {
  readonly publish: (state: SyncedState) => void;
  readonly watch: (follow: (state: SyncedState) => void) => () => void;
  readonly ask: (answered: (state: SyncedState) => void) => () => void;
  readonly answer: (held: () => SyncedState | undefined) => () => void;
};

type Channel = Pick<
  BroadcastChannel,
  'postMessage' | 'addEventListener' | 'removeEventListener'
>;

const sender = {
  version: z.literal(syncVersion),
  build: z.literal(studioBuildId),
};

const envelopeSchema = z.discriminatedUnion('kind', [
  z.object({
    ...sender,
    kind: z.literal('change'),
    state: z.custom<SyncedState>(() => true),
  }),
  z.object({ ...sender, kind: z.literal('ask'), ask: z.string() }),
  z.object({
    ...sender,
    kind: z.literal('answer'),
    ask: z.string(),
    state: z.custom<SyncedState>(() => true),
  }),
]);

type Envelope = z.infer<typeof envelopeSchema>;

type Message =
  | { readonly kind: 'change'; readonly state: SyncedState }
  | { readonly kind: 'ask'; readonly ask: string }
  | {
      readonly kind: 'answer';
      readonly ask: string;
      readonly state: SyncedState;
    };

/**
 * Syncs through one channel the tab opens on first use. A message is trusted
 * on its build id alone, so tabs on different builds ignore each other. An
 * answer names the ask it is for, so only the tab that asked takes it.
 */
export function channelStoreSync(open: () => Channel | undefined): StoreSync {
  let channel: Channel | undefined;
  const opened = (): Channel | undefined => (channel ??= open());
  const post = (message: Message): void => {
    opened()?.postMessage({
      version: syncVersion,
      build: studioBuildId,
      ...message,
    });
  };
  const hear = (heard: (envelope: Envelope) => void): (() => void) => {
    const received = (event: MessageEvent): void => {
      const envelope = envelopeSchema.safeParse(event.data);
      if (envelope.success) {
        heard(envelope.data);
      }
    };
    const target = opened();
    target?.addEventListener('message', received);
    return () => {
      target?.removeEventListener('message', received);
    };
  };
  return {
    publish: (state) => {
      post({ kind: 'change', state });
    },
    watch: (follow) =>
      hear((envelope) => {
        if (envelope.kind === 'change') {
          follow(envelope.state);
        }
      }),
    ask: (answered) => {
      const ask = crypto.randomUUID();
      const stop = hear((envelope) => {
        if (envelope.kind === 'answer' && envelope.ask === ask) {
          answered(envelope.state);
        }
      });
      post({ kind: 'ask', ask });
      return stop;
    },
    answer: (held) =>
      hear((envelope) => {
        const state = envelope.kind === 'ask' ? held() : undefined;
        if (envelope.kind === 'ask' && state !== undefined) {
          post({ kind: 'answer', ask: envelope.ask, state });
        }
      }),
  };
}

/** The sync between this browser's studio tabs. */
export const browserStoreSync = channelStoreSync(() =>
  typeof BroadcastChannel === 'undefined'
    ? undefined
    : new BroadcastChannel(syncChannelName),
);
