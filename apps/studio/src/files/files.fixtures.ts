import { saerskrivenYamlCodec } from '@saerskriven/formats';
import { brotliWasm } from '@saerskriven/formats/fixtures';
import { writeShareLink } from '@saerskriven/formats/share-link';
import type { Model } from '@saerskriven/model';
import { committedText, testDataPath } from '@saerskriven/model/fixtures';
import { renderSvg } from '@saerskriven/render';
import { act } from '@testing-library/react';
import { Result } from 'effect';
import { statSync } from 'node:fs';
import {
  RecoveryProblem,
  recoveryStorageKey,
} from '../store/recovery-storage.js';
import {
  StudioFailure,
  initialState,
  placeholderModel,
} from '../store/state.js';
import { addedProcess, sampleModel } from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import type { SyncedState } from '../store/sync.js';
import {
  OpenOutcome,
  SaveOutcome,
  fileOwnership,
  readWithin,
  type ChosenFile,
  type FileContent,
  type FileBridge,
  type FileResult,
  type RecentFile,
  type SaveFileType,
} from './bridge.js';
import type { RenderExports } from './export-commands.js';
import type { RecentEntry, RecentStore } from './recent-store.js';
import type { ShareLinks } from './share-link.js';
import { writeClipboard } from '../system-clipboard.js';

/**
 * The bytes a PNG file opens with, so a spec can tell one from other content
 * without reading the whole file.
 */
export const pngSignature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

/**
 * Render services that answer without WebAssembly, one field at a time
 * replaceable by the spec that is about that field.
 */
export function specRenders(
  overrides: Partial<RenderExports> = {},
): RenderExports {
  const assets = { wasm: new Uint8Array(), fonts: [] };
  return {
    pdfAssets: () => Promise.resolve(Result.succeed(assets)),
    compile: () => Promise.resolve(Result.succeed(new Uint8Array([37, 80]))),
    pngAssets: () => Promise.resolve(Result.succeed(assets)),
    draw: (diagram, model, locale) =>
      Promise.resolve(
        Result.succeed({
          png: pngSignature,
          width: 2,
          height: 1,
          unplaced: renderSvg(diagram, model, locale).unplaced,
        }),
      ),
    ...overrides,
  };
}

/**
 * A file a spec hands to a bridge, standing in for a browser `File`. Its size
 * is the text's, and a spec that controls when or how the read settles passes
 * its own `read`.
 */
export function chosenFile(
  name: string,
  text: string,
  read: () => Promise<string> = () => Promise.resolve(text),
): ChosenFile {
  return { name, size: Buffer.byteLength(text, 'utf8'), text: read };
}

/** A file of `size` bytes whose read fails, as one moved after it was chosen. */
export const unreadableFile = (name: string, size: number): ChosenFile => ({
  name,
  size,
  text: () => Promise.reject(new Error('The file was moved.')),
});

/**
 * A Threat Dragon document whose one diagram lacks what the wire schema
 * requires, so the codec claims it and refuses it with a path.
 */
export const brokenThreatDragonText = JSON.stringify({
  version: '2.0',
  summary: { title: 'Broken' },
  detail: { diagrams: [{ id: 0 }] },
});

/** The store's sample model as the native format writes it. */
export const sampleNativeText = saerskrivenYamlCodec.write(sampleModel).output;

/** Adds a process to the open model, one undoable edit that dirties the file. */
export const edit = (): void => {
  act(() => {
    dispatch(addedProcess);
  });
};

/**
 * The two ways a start leaves a stored session unread, under the words a spec
 * title gives each: a restore it did not attempt because the last one was not
 * seen to finish drawing, and a snapshot it could not read.
 */
export const unreadSessions = [
  ['left unrestored', RecoveryProblem.RestoreUnfinished()],
  ['that could not be read', RecoveryProblem.Unsupported()],
] as const;

/** The text {@link startUnread} leaves in recovery storage, standing in for a session. */
export const storedSession = 'a stored session';

/**
 * Puts the store and recovery storage where a start that left the stored
 * session unread leaves them: the placeholder with nothing edited, under the
 * notice for `problem`, and the session still stored.
 */
export const startUnread = (problem: RecoveryProblem): void => {
  globalThis.localStorage.setItem(recoveryStorageKey, storedSession);
  modelStore.setState(
    {
      ...initialState(placeholderModel),
      recoveryUnread: true,
      lastFailure: StudioFailure.StoredRecoveryRejected({ problem }),
    },
    true,
  );
};

/** What recovery storage holds now, or `null` once it is cleared. */
export const heldInRecovery = (): string | null =>
  globalThis.localStorage.getItem(recoveryStorageKey);

/**
 * A tab sync whose other tab a spec drives: `reaches` hands the session that
 * tab's result, as the channel would.
 */
export function anotherTab() {
  let follow: ((state: SyncedState) => void) | undefined;
  return {
    sync: {
      watch: (next: (state: SyncedState) => void) => {
        follow = next;
        return () => undefined;
      },
    },
    reaches: (state: SyncedState) => {
      act(() => {
        follow?.(state);
      });
    },
  };
}

/**
 * Stubs the object URL calls and the anchor click a download goes through, and
 * answers with the names downloaded, in order. `vi.unstubAllGlobals` and
 * `vi.restoreAllMocks` undo it.
 */
export function recordDownloads(): readonly string[] {
  const downloads: string[] = [];
  vi.stubGlobal(
    'URL',
    class extends URL {
      static override createObjectURL(): string {
        return 'blob:model';
      }
      static override revokeObjectURL(): void {}
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
  return downloads;
}

/** A stand-in for the browser's open picker, answering with file handles. */
export const openPicker = () =>
  vi.fn<() => Promise<ReturnType<typeof handleFor>[]>>();

/** The error a browser picker rejects with when the person dismisses it. */
export const dismissal = (): DOMException =>
  new DOMException('The user dismissed the picker.', 'AbortError');

/**
 * A browser file handle whose writes and completion a spec controls. It is
 * the same entry as any handle of the same name, and the browser grants its
 * permission.
 */
export const handleFor = (
  name: string,
  text: string,
  written: FileContent[],
  close: () => Promise<void> = () => Promise.resolve(),
) => ({
  name,
  getFile: () => Promise.resolve(chosenFile(name, text)),
  createWritable: () =>
    Promise.resolve({
      write: (chunk: FileContent) => {
        written.push(chunk);
        return Promise.resolve();
      },
      close,
    }),
  isSameEntry: (other: { readonly name: string }) =>
    Promise.resolve(other.name === name),
  requestPermission: () => Promise.resolve<PermissionState>('granted'),
});

/** A recent list held in memory, standing in for IndexedDB, which jsdom lacks. */
export function memoryRecentStore(): RecentStore {
  let entries: readonly RecentEntry[] = [];
  return {
    read: () => Promise.resolve(entries),
    update: (change) => {
      entries = change(entries);
      return Promise.resolve();
    },
  };
}

/** A promise whose result a spec supplies after starting concurrent operations. */
export function deferred<Value>() {
  let resolveValue: ((value: Value) => void) | undefined;
  let rejectValue: ((reason: Error) => void) | undefined;
  const promise = new Promise<Value>((resolve, reject) => {
    resolveValue = resolve;
    rejectValue = reject;
  });
  return {
    promise,
    resolve: (value: Value): void => {
      resolveValue?.(value);
    },
    reject: (reason: Error): void => {
      rejectValue?.(reason);
    },
  };
}

const settlement = {
  Chosen: true,
  TooLarge: false,
  Unreadable: false,
  Cancelled: 'unchanged',
  NoPicker: 'unchanged',
  Gone: false,
  Declined: 'unchanged',
  Written: true,
  Refused: true,
} as const satisfies Record<
  (OpenOutcome | SaveOutcome)['_tag'],
  boolean | 'unchanged'
>;

/**
 * Settles a bridge outcome as the session settles one whose text the codec
 * accepts, for platform-level specs.
 */
export async function settled<Outcome extends OpenOutcome | SaveOutcome>(
  pending: Promise<FileResult<Outcome>>,
): Promise<Outcome> {
  const result = await pending;
  result.settle(settlement[result.outcome._tag]);
  return result.outcome;
}

/** A committed file under `test-data` with its on-disk byte count. */
export function vendoredFile(path: string): ChosenFile {
  const text = committedText(path);
  return {
    name: path.split('/').at(-1) ?? path,
    size: statSync(testDataPath(path)).size,
    text: () => Promise.resolve(text),
  };
}

type Recorded = {
  readonly name: string;
  readonly text: string;
  readonly bytes?: Uint8Array;
  readonly elsewhere: boolean;
};

type Releases = { count: number };

/**
 * A bridge recording writes, picker offers in order, whether each save-as
 * asked to start beside the file held, and releases.
 */
export type SpecBridge = FileBridge & {
  readonly writes: readonly Recorded[];
  readonly offered: readonly (readonly SaveFileType[])[];
  readonly besides: readonly boolean[];
  readonly releases: Releases;
};

type SpecBridgeOptions = {
  readonly offers?: ChosenFile;
  readonly chooses?: string;
  readonly picker?: boolean;
  readonly save?: SaveOutcome;
  readonly recent?: readonly ChosenFile[];
  readonly reopens?: OpenOutcome;
};

/**
 * A bridge reading through the size bound it is handed and recording the
 * writes. By default an open is cancelled and a save writes the proposed name.
 * It holds the name of the file an open or a save-as settled on, as the
 * browser's bridge holds that file's handle. Given `recent`, it keeps a recent
 * list by name, most recent first, which each name a settlement adopts joins
 * at the top. A reopen reads that file, or answers `reopens`, and a file it
 * finds gone leaves the list.
 */
export function specBridge(options: SpecBridgeOptions = {}): SpecBridge {
  const recent = (options.recent ?? []).map(({ name }) => name);
  const keep = (names: readonly string[]): void => {
    recent.splice(0, recent.length, ...names);
  };
  const ownership = fileOwnership<string>((name) => {
    keep([name, ...recent.filter((kept) => kept !== name)]);
  });
  const writes: Recorded[] = [];
  const offered: (readonly SaveFileType[])[] = [];
  const besides: boolean[] = [];
  const releases: Releases = { count: 0 };

  const request = async <Outcome>(
    work: () => Promise<Outcome>,
    candidate: (outcome: Outcome) => string | undefined,
  ): Promise<FileResult<Outcome>> => {
    const complete = ownership.begin();
    const outcome = await work();
    return complete(outcome, candidate(outcome));
  };

  const opened = (maxBytes: number): Promise<OpenOutcome> => {
    if (options.picker === false) {
      return Promise.resolve(OpenOutcome.NoPicker());
    }
    return options.offers === undefined
      ? Promise.resolve(OpenOutcome.Cancelled())
      : readWithin(options.offers, maxBytes);
  };

  const reopened = async (
    file: RecentFile,
    maxBytes: number,
  ): Promise<OpenOutcome> => {
    const kept = options.recent?.find(({ name }) => name === file.name);
    const outcome =
      options.reopens ??
      (kept === undefined
        ? OpenOutcome.Gone({ name: file.name })
        : await readWithin(kept, maxBytes));
    if (OpenOutcome.$is('Gone')(outcome)) {
      keep(recent.filter((name) => name !== file.name));
    }
    return outcome;
  };

  const answer = (
    name: string,
    content: FileContent,
    elsewhere: boolean,
  ): Promise<SaveOutcome> => {
    const outcome = options.save ?? SaveOutcome.Written({ name });
    if (SaveOutcome.$is('Written')(outcome)) {
      writes.push({
        name: outcome.name,
        text: typeof content === 'string' ? content : '',
        bytes: typeof content === 'string' ? undefined : content,
        elsewhere,
      });
    }
    return Promise.resolve(outcome);
  };

  return {
    writes,
    offered,
    besides,
    releases,
    open: (maxBytes) =>
      request(
        () => opened(maxBytes),
        () => options.offers?.name,
      ),
    received: (file, maxBytes) =>
      request(
        () => readWithin(file, maxBytes),
        () => undefined,
      ),
    reopen: (file, maxBytes) =>
      request(
        () => reopened(file, maxBytes),
        () => file.name,
      ),
    keepsRecent: () => options.recent !== undefined,
    recentFiles: () =>
      Promise.resolve(
        options.recent === undefined
          ? []
          : recent.map((name) => ({ key: name, name })),
      ),
    clearRecent: () => {
      keep([]);
      return Promise.resolve();
    },
    save: (name, text) => {
      const held = ownership.current();
      return request(
        () => answer(name, text, false),
        () => held,
      );
    },
    saveAs: (name, types, text, beside = false) => {
      const previous = beside ? undefined : ownership.current();
      besides.push(beside);
      const chosen =
        options.picker === false ? name : (options.chooses ?? name);
      return request(
        () => {
          offered.push(types);
          return answer(chosen, text(chosen), true);
        },
        (outcome) =>
          SaveOutcome.$is('Written')(outcome) && options.picker !== false
            ? chosen
            : previous,
      );
    },
    exportFile: (name, type, content) => {
      offered.push([type]);
      const chosen =
        options.picker === false ? name : (options.chooses ?? name);
      return answer(chosen, content, true);
    },
    asksWhere: () => options.picker !== false,
    writesBack: () => ownership.current() !== undefined,
    release: () => {
      ownership.release();
      releases.count += 1;
    },
  };
}

/**
 * The module loader and clipboard a session reads and writes links through:
 * the built module, or what `module` answers, behind a spy counting loads.
 */
export function specLinks(
  module: ShareLinks['module'] = () =>
    Promise.resolve(Result.succeed(brotliWasm())),
) {
  const loads = vi.fn<ShareLinks['module']>(module);
  const links: ShareLinks = { module: loads, copy: writeClipboard };
  return { links, loads };
}

/** The fragment of the link `model` shares from the page the spec is on. */
export const fragmentOf = async (model: Model): Promise<string> =>
  new URL(
    Result.getOrThrow(
      await writeShareLink(model, globalThis.location.href, brotliWasm()),
    ),
  ).hash;

/** Puts the page at `address` without a navigation or a `hashchange`. */
export const visit = (address: string): void => {
  globalThis.history.replaceState(null, '', address);
};

/** Puts a fragment in the address as a paste into the address bar does, with its `hashchange`. */
export const paste = (fragment: string): void => {
  act(() => {
    visit(fragment);
    globalThis.dispatchEvent(new HashChangeEvent('hashchange'));
  });
};
