import { readLimits, saerskrivenYamlCodec } from '@saerskriven/formats';
import { locales, type Locale } from '@saerskriven/i18n';
import { act, renderHook, waitFor } from '@testing-library/react';
import { activeTranslator, chooseLanguage } from '../messages/locale.js';
import { FileLifecycle, initialState } from '../store/state.js';
import { isDirty } from '../store/selectors.js';
import { Action } from '../store/actions.js';
import { dispatch, modelStore } from '../store/store.js';
import type { StoreSync } from '../store/sync.js';
import {
  actorElement,
  foreignSource,
  nativeSource,
  recordedModel,
  sampleModel,
  placeholderModel,
} from '../store/store.fixtures.js';
import type { RenderExports } from './export-commands.js';
import {
  SaveOutcome,
  type ChosenFile,
  type FileBridge,
  type FileContent,
  type SaveFileType,
} from './bridge.js';
import { browserFileBridge } from './browser-bridge.js';
import { useFileSession } from './file-commands.js';
import {
  anotherTab,
  chosenFile,
  deferred,
  dismissal,
  edit,
  handleFor,
  heldInRecovery,
  openPicker,
  recordDownloads,
  sampleNativeText,
  specBridge,
  specRenders,
  startUnread,
  storedSession,
  unreadSessions,
  unreadableFile,
  vendoredFile,
} from './files.fixtures.js';

let downloads: readonly string[] = [];

const failedFiles: readonly ChosenFile[] = [
  { ...chosenFile('large.yaml', ''), size: readLimits.maxTextBytes + 1 },
  unreadableFile('unreadable.yaml', 0),
  chosenFile('notes.txt', 'not a model'),
  chosenFile('broken.otm', 'otmVersion: 0.2.0'),
];

const session = (
  bridge: FileBridge,
  renders?: RenderExports,
  sync?: Pick<StoreSync, 'watch'>,
) => renderHook(() => useFileSession(bridge, renders, sync)).result;

type Asked = { suggestedName: string; types: readonly SaveFileType[] };

const dismissed = (): Promise<never> => Promise.reject(dismissal());

const refusedWrite = () =>
  Promise.resolve({
    name: 'chosen.yaml',
    createWritable: () => Promise.reject(new Error('NotAllowedError')),
  });

const restored = (name: string, source = nativeSource): void => {
  modelStore.setState(
    {
      ...initialState(sampleModel),
      file: FileLifecycle.Opened({ name, source }),
    },
    true,
  );
};

beforeEach(() => {
  browserFileBridge.release();
  downloads = recordDownloads();
  modelStore.setState(initialState(sampleModel), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  chooseLanguage('en-CA');
  globalThis.localStorage.clear();
});

describe('useFileSession', () => {
  describe.each(['open', 'fallback', 'save'] as const)(
    'a failed %s beside a successful Open',
    (older) => {
      it.each([
        ['failure first', 'native'],
        ['success first', 'native'],
        ['failure first', 'fallback'],
        ['success first', 'fallback'],
      ] as const)(
        'keeps the newer file when callbacks finish %s (%s)',
        async (order, newer) => {
          const failure = deferred<void>();
          const success = deferred<string>();
          const original: FileContent[] = [];
          const replacement: FileContent[] = [];
          const text = vi.fn<() => Promise<string>>(() => success.promise);
          const picker = openPicker().mockResolvedValueOnce([
            handleFor(
              'original.yaml',
              sampleNativeText,
              original,
              () => failure.promise,
            ),
          ]);
          vi.stubGlobal('showOpenFilePicker', picker);
          const result = session(browserFileBridge);
          await act(() => {
            result.current.commands.open();
            return Promise.resolve();
          });
          edit();
          if (older === 'open') {
            picker.mockResolvedValueOnce([
              {
                ...handleFor('failed.yaml', sampleNativeText, []),
                getFile: () =>
                  Promise.resolve(
                    chosenFile('failed.yaml', sampleNativeText, () =>
                      failure.promise.then(() => sampleNativeText),
                    ),
                  ),
              },
            ]);
          }
          act(() => {
            if (older === 'fallback') {
              void result.current.receive(
                chosenFile('failed.yaml', sampleNativeText, () =>
                  failure.promise.then(() => sampleNativeText),
                ),
              );
            } else {
              result.current.commands[older]();
              if (older === 'open') {
                result.current.confirmOpen();
              }
            }
          });
          picker.mockResolvedValueOnce([
            {
              ...handleFor('replacement.yaml', sampleNativeText, replacement),
              getFile: () =>
                Promise.resolve(
                  chosenFile('replacement.yaml', sampleNativeText, text),
                ),
            },
          ]);
          act(() => {
            if (newer === 'fallback') {
              void result.current.receive(
                chosenFile('replacement.yaml', sampleNativeText, text),
              );
            } else {
              result.current.commands.open();
              result.current.confirmOpen();
            }
          });
          await waitFor(() => {
            expect(text).toHaveBeenCalledTimes(1);
          });
          await act(async () => {
            if (order === 'failure first') {
              failure.reject(new Error('NotAllowedError'));
              success.resolve(sampleNativeText);
            } else {
              success.resolve(sampleNativeText);
              failure.reject(new Error('NotAllowedError'));
            }
            await Promise.allSettled([failure.promise, success.promise]);
          });
          expect(modelStore.getState().file).toMatchObject({
            _tag: 'Opened',
            name: 'replacement.yaml',
          });
          expect(modelStore.getState().lastFailure).toBeUndefined();
          await act(() => {
            result.current.commands.save();
            return Promise.resolve();
          });
          expect(replacement).toHaveLength(newer === 'native' ? 1 : 0);
          expect(downloads).toEqual(
            newer === 'native' ? [] : ['replacement.yaml'],
          );
        },
      );
    },
  );

  it.each(['save', 'saveAs'] as const)(
    'retries a refused %s through the original handle',
    async (command) => {
      const written: FileContent[] = [];
      const original = handleFor('original.yaml', sampleNativeText, written);
      const elsewhere = handleFor('elsewhere.yaml', sampleNativeText, []);
      vi.stubGlobal('showOpenFilePicker', () => Promise.resolve([original]));
      vi.stubGlobal('showSaveFilePicker', () => Promise.resolve(elsewhere));
      const result = session(browserFileBridge);
      await act(() => {
        result.current.commands.open();
        return Promise.resolve();
      });
      edit();
      const before = modelStore.getState();
      vi.spyOn(
        command === 'save' ? original : elsewhere,
        'createWritable',
      ).mockRejectedValueOnce(new Error('NotAllowedError'));
      await act(() => {
        result.current.commands[command]();
        return Promise.resolve();
      });
      expect(modelStore.getState().file).toBe(before.file);
      expect(modelStore.getState().lastFailure?._tag).toBe('Save');
      expect(isDirty(modelStore.getState())).toBe(true);
      await act(() => {
        result.current.commands.save();
        return Promise.resolve();
      });
      expect(written).toHaveLength(1);
      expect(downloads).toEqual([]);
      expect(isDirty(modelStore.getState())).toBe(false);
    },
  );

  it('keeps what was done while a save was being written as unsaved', async () => {
    const writing = deferred<void>();
    const written: FileContent[] = [];
    const original = handleFor(
      'original.yaml',
      sampleNativeText,
      written,
      () => writing.promise,
    );
    vi.stubGlobal('showOpenFilePicker', () => Promise.resolve([original]));
    const result = session(browserFileBridge);
    await act(() => {
      result.current.commands.open();
      return Promise.resolve();
    });
    edit();
    const { present: saved } = modelStore.getState();
    act(() => {
      result.current.commands.save();
    });
    act(() => {
      dispatch(
        Action.RenameElement({ elementId: actorElement, name: 'Later' }),
      );
    });
    await act(async () => {
      writing.resolve();
      await writing.promise;
    });

    await waitFor(() => {
      expect(modelStore.getState().saved).toBe(saved);
    });
    expect(isDirty(modelStore.getState())).toBe(true);
    act(() => {
      result.current.commands.close();
    });
    expect(result.current.closing).toBe(true);
  });

  describe('a Save with no file to write back to', () => {
    it.each(['save', 'saveAs'] as const)(
      'asks the save picker for the name and formats Save as offers, from %s',
      async (command) => {
        const asked: Asked[] = [];
        vi.stubGlobal('showSaveFilePicker', (options: Asked) => {
          asked.push(options);
          return dismissed();
        });
        restored('model.json', foreignSource);
        const result = session(browserFileBridge);

        await act(() => {
          result.current.commands[command]();
          return Promise.resolve();
        });

        expect(asked).toHaveLength(1);
        expect(asked[0].suggestedName).toBe('model.json');
        expect(asked[0].types.map(({ description }) => description)).toEqual([
          'Threat Dragon JSON',
          'Saerskriven YAML',
        ]);
      },
    );

    it.each(['a reload', 'another tab', 'an OTM open'] as const)(
      'asks once after %s, then writes to the file it chose without asking',
      async (lost) => {
        const original: FileContent[] = [];
        const chosen: FileContent[] = [];
        const savePicker = vi.fn<() => Promise<ReturnType<typeof handleFor>>>(
          () => Promise.resolve(handleFor('chosen.yaml', '', chosen)),
        );
        vi.stubGlobal(
          'showOpenFilePicker',
          openPicker()
            .mockResolvedValueOnce([
              handleFor('model.yaml', sampleNativeText, original),
            ])
            .mockResolvedValueOnce([
              handleFor(
                'source.otm',
                await vendoredFile('otm/example.json').text(),
                [],
              ),
            ]),
        );
        vi.stubGlobal('showSaveFilePicker', savePicker);
        const other = anotherTab();
        const result = session(browserFileBridge, undefined, other.sync);
        if (lost === 'a reload') {
          restored('model.yaml');
          edit();
        } else {
          await act(() => {
            result.current.commands.open();
            return Promise.resolve();
          });
          if (lost === 'another tab') {
            edit();
            other.reaches({
              ...modelStore.getState(),
              recoveryCurrent: true,
              opensAnother: false,
              saves: false,
            });
          } else {
            await act(() => {
              result.current.commands.open();
              return Promise.resolve();
            });
          }
        }
        expect(modelStore.getState().file).toMatchObject({
          name: lost === 'an OTM open' ? 'source.yaml' : 'model.yaml',
        });
        expect(isDirty(modelStore.getState())).toBe(true);

        act(() => {
          result.current.commands.save();
        });
        await waitFor(() => {
          expect(chosen).toHaveLength(1);
        });

        expect(savePicker).toHaveBeenCalledOnce();
        expect(modelStore.getState().file).toMatchObject({
          _tag: 'Opened',
          name: 'chosen.yaml',
        });
        expect(isDirty(modelStore.getState())).toBe(false);

        act(() => {
          result.current.commands.save();
        });
        await waitFor(() => {
          expect(chosen).toHaveLength(2);
        });

        expect(savePicker).toHaveBeenCalledOnce();
        expect(original).toEqual([]);
        expect(downloads).toEqual([]);
      },
    );

    describe.each(['save', 'saveAs'] as const)('from %s', (command) => {
      it.each([
        { answer: 'was dismissed', picked: dismissed, failure: undefined },
        { answer: 'refused the write', picked: refusedWrite, failure: 'Save' },
      ] as const)(
        'keeps the work unsaved in every tab where the picker $answer, and Open and New still ask',
        async ({ picked, failure }) => {
          vi.stubGlobal('showSaveFilePicker', picked);
          restored('model.yaml');
          edit();
          const before = modelStore.getState();
          const result = session(browserFileBridge);

          await act(() => {
            result.current.commands[command]();
            return Promise.resolve();
          });

          const after = modelStore.getState();
          expect(after.lastFailure?._tag).toBe(failure);
          expect(after.file).toBe(before.file);
          expect(after.saved).toBe(before.saved);
          expect(isDirty(after)).toBe(true);

          act(() => {
            result.current.commands.open();
            result.current.commands.close();
          });

          expect(result.current.opening).toBe(true);
          expect(result.current.closing).toBe(true);
        },
      );
    });

    it('downloads under the file name where the browser has no save picker, and counts that as saved', async () => {
      restored('model.yaml');
      edit();
      const result = session(browserFileBridge);

      await act(() => {
        result.current.commands.save();
        return Promise.resolve();
      });

      expect(downloads).toEqual(['model.yaml']);
      expect(isDirty(modelStore.getState())).toBe(false);
    });
  });

  describe.each(['save', 'saveAs'] as const)('an overlapping %s', (command) => {
    it.each([
      'picker refusal',
      'codec refusal',
      'successful open',
      'cancelled open',
      'close',
      'newer save',
      'newer save-as',
      'stale write refusal',
      'save finishes first',
    ] as const)('keeps the association consistent after %s', async (change) => {
      const writes: Record<string, FileContent[]> = {
        'original.yaml': [],
        'elsewhere.yaml': [],
        'replacement.yaml': [],
      };
      let finish: (() => void) | undefined;
      const pending = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const close = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
      close.mockImplementationOnce(() =>
        pending.then(() =>
          change === 'stale write refusal'
            ? Promise.reject(new Error('NotAllowedError'))
            : undefined,
        ),
      );
      const original = handleFor(
        'original.yaml',
        sampleNativeText,
        writes['original.yaml'],
        command === 'save' ? close : undefined,
      );
      const elsewhere = handleFor(
        'elsewhere.yaml',
        sampleNativeText,
        writes['elsewhere.yaml'],
        command === 'saveAs' ? close : undefined,
      );
      const replacement = handleFor(
        'replacement.yaml',
        sampleNativeText,
        writes['replacement.yaml'],
      );
      const picker = openPicker()
        .mockResolvedValueOnce([original])
        .mockResolvedValue([replacement]);
      vi.stubGlobal('showOpenFilePicker', picker);
      vi.stubGlobal('showSaveFilePicker', () => Promise.resolve(elsewhere));
      const result = session(browserFileBridge);
      await act(() => {
        result.current.commands.open();
        return Promise.resolve();
      });
      edit();
      act(() => {
        result.current.commands[command]();
      });
      await waitFor(() => {
        expect(close).toHaveBeenCalledTimes(1);
      });

      if (change === 'save finishes first') {
        await act(async () => {
          finish?.();
          await pending;
        });
      }
      await act(async () => {
        switch (change) {
          case 'codec refusal': {
            await result.current.receive(
              chosenFile('notes.txt', 'not a model'),
            );
            break;
          }
          case 'close': {
            result.current.confirmClose();
            break;
          }
          case 'newer save': {
            result.current.commands.save();
            break;
          }
          case 'newer save-as': {
            vi.stubGlobal('showSaveFilePicker', () =>
              Promise.resolve(replacement),
            );
            result.current.commands.saveAs();
            break;
          }
          case 'picker refusal':
            picker.mockRejectedValueOnce(new Error('NotAllowedError'));
            result.current.commands.open();
            result.current.confirmOpen();
            break;
          case 'save finishes first': {
            picker.mockRejectedValueOnce(new Error('NotAllowedError'));
            result.current.commands.open();
            break;
          }
          case 'cancelled open': {
            picker.mockRejectedValueOnce(dismissal());
            result.current.commands.open();
            result.current.confirmOpen();
            break;
          }
          case 'successful open':
          case 'stale write refusal': {
            result.current.commands.open();
            result.current.confirmOpen();
          }
        }
      });
      const later = modelStore.getState();
      await act(async () => {
        finish?.();
        await pending;
      });

      expect(modelStore.getState().present).toBe(later.present);
      expect(modelStore.getState().saved).toBe(later.saved);
      expect(modelStore.getState().lastFailure).toBe(later.lastFailure);
      const held =
        change === 'cancelled open' || change === 'newer save'
          ? 'original.yaml'
          : change === 'successful open' ||
              change === 'stale write refusal' ||
              change === 'newer save-as'
            ? 'replacement.yaml'
            : undefined;
      expect(modelStore.getState().file).toMatchObject(
        held === undefined
          ? FileLifecycle.NoFile()
          : { _tag: 'Opened', name: held },
      );
      const counts = Object.fromEntries(
        Object.entries(writes).map(([name, values]) => [name, values.length]),
      );
      await act(() => {
        result.current.commands.save();
        return Promise.resolve();
      });

      const destination = held ?? 'elsewhere.yaml';
      expect(downloads).toEqual([]);
      for (const [name, values] of Object.entries(writes)) {
        expect(values).toHaveLength(
          counts[name] + (name === destination ? 1 : 0),
        );
      }
      expect(modelStore.getState().file).toMatchObject({
        _tag: 'Opened',
        name: destination,
      });
    });
  });

  describe.each(['read first', 'save first'] as const)(
    'a fallback selection and Save As complete %s',
    (order) => {
      it.each(['chosen', 'unreadable', 'refused', 'cancelled'] as const)(
        'keeps the next Save target consistent when the selection is %s',
        async (outcome) => {
          const original: FileContent[] = [];
          const elsewhere: FileContent[] = [];
          let finishRead: (() => void) | undefined;
          const readPending = new Promise<void>((resolve) => {
            finishRead = resolve;
          });
          let finishSave: (() => void) | undefined;
          const savePending = new Promise<void>((resolve) => {
            finishSave = resolve;
          });
          const close = vi.fn<() => Promise<void>>(() => savePending);
          vi.stubGlobal('showOpenFilePicker', () =>
            Promise.resolve([
              handleFor('original.yaml', sampleNativeText, original),
            ]),
          );
          vi.stubGlobal('showSaveFilePicker', () =>
            Promise.resolve(
              handleFor('elsewhere.yaml', sampleNativeText, elsewhere, close),
            ),
          );
          const result = session(browserFileBridge);
          await act(() => {
            result.current.commands.open();
            return Promise.resolve();
          });
          edit();
          const file = chosenFile('replacement.yaml', sampleNativeText, () =>
            readPending.then(() =>
              outcome === 'unreadable'
                ? Promise.reject(new Error('NotAllowedError'))
                : outcome === 'refused'
                  ? 'not a model'
                  : sampleNativeText,
            ),
          );
          const reading = result.current.receive(
            outcome === 'cancelled' ? undefined : file,
          );
          act(() => {
            result.current.commands.saveAs();
          });
          await waitFor(() => {
            expect(close).toHaveBeenCalledTimes(1);
          });

          for (const readFirst of order === 'read first'
            ? [true, false]
            : [false, true]) {
            await act(async () => {
              if (readFirst) {
                finishRead?.();
                await reading;
              } else {
                finishSave?.();
                await savePending;
              }
            });
          }

          const name = 'elsewhere.yaml';
          expect(modelStore.getState().file).toMatchObject({
            _tag: 'Opened',
            name,
          });
          expect(elsewhere).toHaveLength(1);
          await act(() => {
            result.current.commands.save();
            return Promise.resolve();
          });

          expect(downloads).toEqual([]);
          expect(original).toEqual([]);
          expect(elsewhere).toHaveLength(2);
          expect(modelStore.getState().file).toMatchObject({
            _tag: 'Opened',
            name,
          });
        },
      );
    },
  );

  it('holds one command set for controls and key presses', () => {
    const result = session(specBridge());
    const first = result.current.commands;

    edit();

    expect(result.current.commands).toBe(first);
  });

  it('routes every registered export through the export session', async () => {
    const bridge = specBridge();
    const result = session(bridge, specRenders());

    act(() => {
      result.current.commands.exportDiagram();
      result.current.commands.exportRegister();
      result.current.commands.exportCompleteMarkdown();
      result.current.commands.exportTypst();
      result.current.commands.exportPdf();
      result.current.commands.exportPng();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(6);
    });
    expect(bridge.writes.map((write) => write.name)).toEqual([
      'Untitled.svg',
      'Untitled.md',
      'Untitled.md',
      'Untitled.typ',
      'Untitled.pdf',
      'Untitled.png',
    ]);
  });

  it('reads the model and the file as the command runs, not as it was built', async () => {
    const bridge = specBridge();
    const result = session(bridge);

    edit();
    act(() => {
      result.current.commands.save();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0].text).toContain('Added');
  });

  it('places the file in the format it is already in, offering the picker every one', async () => {
    const bridge = specBridge();
    const result = session(bridge);

    act(() => {
      result.current.commands.saveAs();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0].name).toBe('threat-model.yaml');
    expect(bridge.writes[0].elsewhere).toBe(true);
    expect(bridge.offered[0].map((type) => type.description)).toEqual([
      'Saerskriven YAML',
      'Threat Dragon JSON',
    ]);
  });

  it('names an untitled save-as in the language active when it runs', async () => {
    const bridge = specBridge();
    const result = session(bridge);
    chooseLanguage('sv');

    act(() => {
      result.current.commands.saveAs();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    const untitled = activeTranslator().t('defaults.untitled-file');
    expect(untitled).not.toBe('threat-model');
    expect(bridge.writes[0].name).toBe(`${untitled}.yaml`);
  });

  it('names an untitled save in the language active when it runs', async () => {
    const bridge = specBridge();
    const result = session(bridge);
    chooseLanguage('sv');

    act(() => {
      result.current.commands.save();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    const untitled = activeTranslator().t('defaults.untitled-file');
    expect(untitled).not.toBe('threat-model');
    expect(bridge.writes[0].name).toBe(`${untitled}.yaml`);
  });

  it('keeps an already-named file on a save, whatever the active language', async () => {
    const bridge = specBridge();
    modelStore.setState(
      {
        ...initialState(sampleModel),
        file: FileLifecycle.Opened({
          name: 'model.yaml',
          source: nativeSource,
        }),
      },
      true,
    );
    const result = session(bridge);
    chooseLanguage('sv');

    act(() => {
      result.current.commands.save();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0].name).toBe('model.yaml');
  });

  it('writes through the codec the name the picker came back with names, and saves there after', async () => {
    const bridge = specBridge({ chooses: 'chosen.json' });
    const result = session(bridge);

    act(() => {
      result.current.commands.saveAs();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0].name).toBe('chosen.json');
    expect(bridge.writes[0].text).toContain('"version"');

    act(() => {
      result.current.commands.save();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(2);
    });
    expect(bridge.writes[1]).toMatchObject({
      name: 'chosen.json',
      elsewhere: false,
    });
  });

  it.each(['model.yaml', 'model.json'])(
    'writes %s byte for byte the same in every language',
    async (name) => {
      const written = async (locale: Locale): Promise<string> => {
        modelStore.setState(initialState(sampleModel), true);
        chooseLanguage(locale);
        const bridge = specBridge({ chooses: name });
        const result = session(bridge);
        act(() => {
          result.current.commands.saveAs();
        });
        await waitFor(() => {
          expect(bridge.writes).toHaveLength(1);
        });
        return bridge.writes[0].text;
      };

      const texts = [];
      for (const locale of locales) {
        texts.push(await written(locale));
      }

      expect(texts[0]).not.toBe('');
      expect(new Set(texts).size).toBe(1);
    },
  );

  it('writes a name in no registered format in the one the file is already in', async () => {
    const bridge = specBridge({ chooses: 'notes.txt' });
    const result = session(bridge);

    act(() => {
      result.current.commands.saveAs();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0].name).toBe('notes.txt');
    expect(bridge.writes[0].text).toContain('formatVersion');

    act(() => {
      result.current.commands.save();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(2);
    });
    expect(bridge.writes[1]).toMatchObject({
      name: 'notes.txt',
      elsewhere: false,
    });
  });

  it('asks the format itself where the bridge has no picker to ask it in', async () => {
    const bridge = specBridge({ picker: false });
    const result = session(bridge);

    expect(result.current.asksFormat).toBe(true);

    act(() => {
      result.current.commands.saveAs();
    });

    expect(result.current.choosing).toBe(true);
    expect(bridge.writes).toEqual([]);

    act(() => {
      result.current.chooseFormat('threat-dragon');
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0]).toMatchObject({
      name: 'threat-model.json',
      elsewhere: true,
    });
    expect(result.current.choosing).toBe(false);
  });

  it('opens through the fallback picker where the bridge has none of its own', async () => {
    const clicks = vi.spyOn(HTMLInputElement.prototype, 'click');
    const result = session(specBridge({ picker: false }));
    result.current.attachPicker(document.createElement('input'));

    act(() => {
      result.current.commands.open();
    });

    await waitFor(() => {
      expect(clicks).toHaveBeenCalledTimes(1);
    });
  });

  it('suppresses a stale fallback click after Close', async () => {
    const clicks = vi.spyOn(HTMLInputElement.prototype, 'click');
    const result = session(specBridge({ picker: false }));
    result.current.attachPicker(document.createElement('input'));

    await act(() => {
      result.current.commands.open();
      result.current.commands.close();
      return Promise.resolve();
    });

    expect(clicks).not.toHaveBeenCalled();
    expect(modelStore.getState().present).toBe(placeholderModel);
  });

  it('keeps an older read active when the Save As format menu is cancelled', async () => {
    const pending = deferred<string>();
    const result = session(browserFileBridge);
    const reading = result.current.receive(
      chosenFile('replacement.yaml', sampleNativeText, () => pending.promise),
    );
    act(() => {
      result.current.commands.saveAs();
    });
    expect(result.current.choosing).toBe(true);

    act(() => {
      result.current.cancelChoice();
    });
    await act(async () => {
      pending.resolve(sampleNativeText);
      await reading;
    });

    expect(result.current.choosing).toBe(false);
    expect(modelStore.getState().file).toMatchObject({
      _tag: 'Opened',
      name: 'replacement.yaml',
    });
  });

  describe.each(['picker', 'input'] as const)('a failed %s open', (path) => {
    it.each(failedFiles)(
      'releases the file but keeps the work when $name fails',
      async (file) => {
        const bridge = specBridge({ offers: file });
        const result = session(bridge);
        await act(async () => {
          await result.current.receive(
            chosenFile('model.yaml', sampleNativeText),
          );
        });
        edit();
        const before = modelStore.getState();

        await act(async () => {
          if (path === 'picker') {
            result.current.commands.open();
            result.current.confirmOpen();
          } else {
            await result.current.receive(file);
          }
        });

        await waitFor(() => {
          expect(modelStore.getState().lastFailure).toBeDefined();
        });
        const after = modelStore.getState();
        expect(after.file).toEqual(FileLifecycle.NoFile());
        expect(after.present).toBe(before.present);
        expect(after.past).toBe(before.past);
        expect(after.future).toBe(before.future);
        expect(after.saved).toBe(before.saved);
        expect(after.lastFailure).toBeDefined();
        expect(isDirty(after)).toBe(true);

        act(() => {
          result.current.commands.save();
        });

        await waitFor(() => {
          expect(bridge.writes).toHaveLength(1);
        });
        expect(bridge.writes[0]).toMatchObject({
          name: 'threat-model.yaml',
          text: saerskrivenYamlCodec.write(before.present).output,
        });
        expect(modelStore.getState().file).toMatchObject({
          _tag: 'Opened',
          name: 'threat-model.yaml',
        });
      },
    );
  });

  it.each(['save', 'saveAs'] as const)(
    'retains a refused %s without losing unsaved work',
    async (command) => {
      const bridge = specBridge({
        save: SaveOutcome.Refused({ reason: 'The folder is read only.' }),
      });
      const result = session(bridge);
      await act(async () => {
        await result.current.receive(
          chosenFile('model.yaml', sampleNativeText),
        );
      });
      edit();
      const before = modelStore.getState();

      act(() => {
        result.current.commands[command]();
      });

      await waitFor(() => {
        expect(modelStore.getState().lastFailure).toBeDefined();
      });
      const after = modelStore.getState();
      expect(after.file).toBe(before.file);
      expect(after.present).toBe(before.present);
      expect(after.saved).toBe(before.saved);
      expect(after.past).toBe(before.past);
      expect(after.future).toBe(before.future);
      expect(isDirty(after)).toBe(true);
      expect(bridge.writes).toEqual([]);
    },
  );

  it('keeps the file association when an open is cancelled', async () => {
    const bridge = specBridge();
    const result = session(bridge);
    await act(async () => {
      await result.current.receive(chosenFile('model.yaml', sampleNativeText));
    });
    const before = modelStore.getState();

    await act(async () => {
      result.current.commands.open();
      await result.current.receive(undefined);
    });

    expect(modelStore.getState()).toBe(before);
    expect(bridge.releases.count).toBe(0);
  });

  it('holds what the last crossing cost until it is put away', async () => {
    modelStore.setState(initialState(recordedModel), true);
    const result = session(specBridge({ chooses: 'model.json' }));

    act(() => {
      result.current.commands.saveAs();
    });

    await waitFor(() => {
      expect(result.current.report?.occasion).toBe('save');
    });

    act(() => {
      result.current.dismissReport();
    });

    expect(result.current.report).toBeUndefined();
  });

  it('lets the bridge go of the file it was holding once the file is closed', () => {
    const bridge = specBridge();
    const result = session(bridge);

    act(() => {
      result.current.commands.close();
    });

    expect(bridge.releases.count).toBe(1);
    expect(modelStore.getState().present).toBe(placeholderModel);
  });

  it('lets the bridge go of the file it was holding once another tab reaches a result, and puts its question away', () => {
    const other = anotherTab();
    const bridge = specBridge();
    const result = session(bridge, undefined, other.sync);
    edit();
    act(() => {
      result.current.commands.close();
    });
    expect(result.current.closing).toBe(true);

    other.reaches({
      ...initialState(placeholderModel),
      recoveryCurrent: true,
      opensAnother: true,
      saves: false,
    });

    expect(bridge.releases.count).toBe(1);
    expect(result.current.closing).toBe(false);
    expect(modelStore.getState().present).toBe(placeholderModel);
  });

  it('puts a reopen question away once another tab reaches a result', async () => {
    const other = anotherTab();
    const result = session(
      specBridge({ recent: [chosenFile('model.yaml', sampleNativeText)] }),
      undefined,
      other.sync,
    );
    await waitFor(() => {
      expect(result.current.recent?.files).toHaveLength(1);
    });
    edit();
    act(() => {
      result.current.recent?.reopen({ key: 'model.yaml', name: 'model.yaml' });
    });
    expect(result.current.recent?.asking?.name).toBe('model.yaml');

    other.reaches({
      ...initialState(placeholderModel),
      recoveryCurrent: true,
      opensAnother: true,
      saves: false,
    });

    expect(result.current.recent?.asking).toBeUndefined();
  });

  it('holds the file until the question over unsaved work is answered', () => {
    const bridge = specBridge();
    const result = session(bridge);
    edit();

    act(() => {
      result.current.commands.close();
    });

    expect(result.current.closing).toBe(true);
    expect(bridge.releases.count).toBe(0);

    act(() => {
      result.current.confirmClose();
    });

    expect(bridge.releases.count).toBe(1);
    expect(modelStore.getState().present).toBe(placeholderModel);
  });

  it('holds an open until the question over unsaved work is answered', async () => {
    const result = session(
      specBridge({ offers: chosenFile('model.yaml', sampleNativeText) }),
    );
    edit();
    const before = modelStore.getState().present;

    act(() => {
      result.current.commands.open();
    });

    expect(result.current.opening).toBe(true);
    expect(modelStore.getState().present).toBe(before);

    await act(async () => {
      result.current.confirmOpen();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(modelStore.getState().file).toMatchObject({
        _tag: 'Opened',
        name: 'model.yaml',
      });
    });
    expect(result.current.opening).toBe(false);
  });

  describe.each(unreadSessions)(
    'over a stored session %s, with nothing edited',
    (_how, problem) => {
      it('holds an open until the question is answered, and Cancel leaves the session stored and tells no other tab', async () => {
        startUnread(problem);
        const posted = vi.spyOn(BroadcastChannel.prototype, 'postMessage');
        const result = session(
          specBridge({ offers: chosenFile('model.yaml', sampleNativeText) }),
        );

        act(() => {
          result.current.commands.open();
        });

        expect(result.current.opening).toBe(true);
        expect(modelStore.getState().file._tag).toBe('NoFile');

        act(() => {
          result.current.cancelOpen();
        });

        expect(result.current.opening).toBe(false);
        expect(heldInRecovery()).toBe(storedSession);
        expect(posted).not.toHaveBeenCalled();

        act(() => {
          result.current.commands.open();
        });
        await act(async () => {
          result.current.confirmOpen();
          await Promise.resolve();
        });

        await waitFor(() => {
          expect(modelStore.getState().file).toMatchObject({
            _tag: 'Opened',
            name: 'model.yaml',
          });
        });
        expect(heldInRecovery()).not.toBe(storedSession);
        expect(posted).toHaveBeenCalled();
      });

      it('holds New model until the question is answered, and Cancel leaves the session stored and tells no other tab', () => {
        startUnread(problem);
        const posted = vi.spyOn(BroadcastChannel.prototype, 'postMessage');
        const bridge = specBridge();
        const result = session(bridge);

        act(() => {
          result.current.commands.close();
        });

        expect(result.current.closing).toBe(true);
        expect(bridge.releases.count).toBe(0);

        act(() => {
          result.current.cancelClose();
        });

        expect(result.current.closing).toBe(false);
        expect(heldInRecovery()).toBe(storedSession);
        expect(posted).not.toHaveBeenCalled();

        act(() => {
          result.current.commands.close();
        });
        act(() => {
          result.current.confirmClose();
        });

        expect(heldInRecovery()).toBeNull();
        expect(bridge.releases.count).toBe(1);
      });
    },
  );
});
