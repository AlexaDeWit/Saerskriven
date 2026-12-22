import type { DrawnFlowInput, Model } from '@saerskriven/model';
import {
  diagramId,
  drawnAt,
  drawnFixture,
  elementId,
  parsedFixture,
} from '@saerskriven/model/fixtures';
import { renderRegister, renderSvg, renderTypst } from '@saerskriven/render';
import { typstFontAssets } from '@saerskriven/render/build-assets';
import { PdfFailure } from '@saerskriven/render/pdf';
import {
  drawingFace,
  ResvgFailure,
  type PngImage,
} from '@saerskriven/render/png';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Result } from 'effect';
import { readFileSync } from 'node:fs';
import { activeTranslator, chooseLanguage } from '../messages/locale.js';
import { Action } from '../store/actions.js';
import { initialState, FileLifecycle } from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  foreignSource,
  recordedModel,
  sampleModel,
} from '../store/store.fixtures.js';
import { SaveOutcome } from './bridge.js';
import { useExportCommands, type RenderExports } from './export-commands.js';
import {
  describeExportNotice,
  isRefusal,
  type ExportNotice,
} from './export-notice.js';
import {
  pngSignature,
  specBridge,
  specRenders,
  type SpecBridge,
} from './files.fixtures.js';
import { AssetFailure } from '../asset-failure.js';

const worded = (notice: ExportNotice | undefined) =>
  notice === undefined
    ? undefined
    : describeExportNotice(activeTranslator().t, notice);

const refused = (notice: ExportNotice | undefined): boolean | undefined =>
  notice === undefined ? undefined : isRefusal(notice);

const session = (bridge: SpecBridge, renders = specRenders()) =>
  renderHook(() => useExportCommands(bridge, renders)).result;

const unavailable = () =>
  Promise.resolve(Result.fail(AssetFailure.Unavailable({ reason: 'offline' })));

const headlineOf = async (
  run: (commands: ReturnType<typeof useExportCommands>['commands']) => void,
  renders: RenderExports,
  bridge: SpecBridge = specBridge(),
): Promise<string | undefined> => {
  const result = session(bridge, renders);
  act(() => {
    run(result.current.commands);
  });
  await waitFor(() => {
    expect(refused(result.current.notice)).toBe(true);
  });
  return worded(result.current.notice)?.headline;
};

const noticeOfBoxes = async (unplaced: PngImage['unplaced']) => {
  const bridge = specBridge();
  const draw = () =>
    Promise.resolve(
      Result.succeed({
        png: pngSignature,
        width: 2,
        height: 1,
        unplaced,
        undrawn: ['\u6f22', '\u2713'],
      }),
    );
  const result = session(bridge, specRenders({ draw }));
  act(() => {
    result.current.commands.png();
  });
  await waitFor(() => {
    expect(result.current.notice).toBeDefined();
  });
  expect(bridge.writes).toHaveLength(1);
  expect(refused(result.current.notice)).toBe(false);
  return worded(result.current.notice);
};

const openedState = (model: Model = sampleModel) => ({
  ...initialState(model),
  file: FileLifecycle.Opened({ name: 'model.json', source: foreignSource }),
});

const flow = (id: string, target: string): DrawnFlowInput => ({
  kind: 'flow',
  id,
  name: id,
  description: '',
  outOfScope: false,
  reasonOutOfScope: '',
  source: { kind: 'attached', element: drawnAt(sampleModel)[0].id },
  target: { kind: 'attached', element: target },
  waypoints: [],
  bidirectional: false,
});

const unplacedModel = drawnFixture({
  ...sampleModel,
  diagrams: [
    {
      id: sampleModel.diagrams[0].id,
      title: sampleModel.diagrams[0].title,
      elements: [
        ...drawnAt(sampleModel),
        flow('flow-1', drawnAt(sampleModel)[1].id),
        flow('flow-2', 'flow-1'),
      ],
    },
  ],
});

const badgedModel = parsedFixture({
  ...recordedModel,
  threats: recordedModel.threats.map((threat, index) => ({
    ...threat,
    severity: index === 0 ? 'high' : 'critical',
  })),
});

const selectableElement = drawnAt(sampleModel)[0].id;

beforeEach(() => {
  modelStore.setState(openedState(), true);
});

afterEach(() => {
  vi.useRealTimers();
  chooseLanguage('en-CA');
  globalThis.localStorage.clear();
});

const severalDiagrams = (title: string) => ({
  ...sampleModel,
  diagrams: [
    sampleModel.diagrams[0],
    { id: diagramId('other'), title, placements: [] },
  ],
});

describe('the studio exports', () => {
  it('writes every text projection directly from render under the file name', async () => {
    const bridge = specBridge();
    const result = session(bridge);

    act(() => {
      result.current.commands.diagram();
      result.current.commands.register();
      result.current.commands.typst();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(3);
    });
    expect(bridge.writes.map((write) => write.name)).toEqual([
      'model.svg',
      'model.md',
      'model.typ',
    ]);
    expect(bridge.writes.map((write) => write.text)).toEqual([
      renderSvg(sampleModel.diagrams[0], sampleModel, 'en-CA').svg,
      renderRegister(sampleModel, 'en-CA'),
      renderTypst(sampleModel, 'en-CA').typst,
    ]);
  });

  it('chooses complete or register-only content for each download without editing the model', async () => {
    modelStore.setState(initialState(sampleModel), true);
    const bridge = specBridge();
    const result = session(bridge);
    const before = modelStore.getState();
    act(() => {
      result.current.commands.register(true);
    });
    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(bridge.writes[0].text).toBe(
      renderRegister(sampleModel, 'en-CA', { includeDiagrams: true }),
    );
    act(() => {
      result.current.commands.register();
    });
    await waitFor(() => {
      expect(bridge.writes).toHaveLength(2);
    });
    expect(bridge.writes[1].text).toBe(renderRegister(sampleModel, 'en-CA'));
    expect(modelStore.getState()).toBe(before);
  });

  it('names an untitled export and its file type in the language active when it runs, and frames it in that language', async () => {
    modelStore.setState(initialState(sampleModel), true);
    const bridge = specBridge();
    const result = session(bridge);
    chooseLanguage('sv');

    act(() => {
      result.current.commands.register();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    const { t } = activeTranslator();
    expect(bridge.writes[0].name).toBe(`${t('defaults.untitled-model')}.md`);
    expect(bridge.offered.at(-1)?.[0]?.description).toBe(
      t('reports.markdown-file'),
    );
    expect(bridge.writes[0].text).toBe(renderRegister(sampleModel, 'sv'));
  });

  it.each(['fr-CA', 'sv'] as const)(
    'frames every export in %s when that language is active',
    async (locale) => {
      chooseLanguage(locale);
      const bridge = specBridge();
      const compile = vi.fn<RenderExports['compile']>(() =>
        Promise.resolve(Result.succeed(new Uint8Array([37, 80, 68, 70]))),
      );
      const draw = vi.fn<RenderExports['draw']>(() =>
        Promise.resolve(
          Result.succeed({
            png: pngSignature,
            width: 2,
            height: 1,
            unplaced: [],
            undrawn: [],
          }),
        ),
      );
      modelStore.setState(openedState(badgedModel), true);
      const result = session(bridge, specRenders({ compile, draw }));

      act(() => {
        result.current.commands.diagram();
        result.current.commands.register();
        result.current.commands.typst();
        result.current.commands.pdf();
        result.current.commands.png();
      });

      await waitFor(() => {
        expect(bridge.writes).toHaveLength(5);
      });
      const written = (extension: string): string | undefined =>
        bridge.writes.find((write) => write.name.endsWith(extension))?.text;
      const diagram = badgedModel.diagrams[0];
      const exported = {
        svg: renderSvg(diagram, badgedModel, locale).svg,
        md: renderRegister(badgedModel, locale),
        typ: renderTypst(badgedModel, locale).typst,
      };
      const english = {
        svg: renderSvg(diagram, badgedModel, 'en-CA').svg,
        md: renderRegister(badgedModel, 'en-CA'),
        typ: renderTypst(badgedModel, 'en-CA').typst,
      };
      for (const extension of ['svg', 'md', 'typ'] as const) {
        expect(written(`.${extension}`)).toBe(exported[extension]);
        expect(exported[extension]).not.toBe(english[extension]);
      }
      expect(compile).toHaveBeenCalledWith(exported.typ, expect.anything());
      expect(draw).toHaveBeenCalledWith(
        diagram,
        badgedModel,
        locale,
        expect.anything(),
      );
    },
  );

  it('frames an export in the language chosen since the last one', async () => {
    const bridge = specBridge();
    const draw = vi.fn<RenderExports['draw']>(() =>
      Promise.resolve(
        Result.succeed({
          png: pngSignature,
          width: 2,
          height: 1,
          unplaced: [],
          undrawn: [],
        }),
      ),
    );
    const result = session(bridge, specRenders({ draw }));

    act(() => {
      result.current.commands.register();
      result.current.commands.png();
    });
    await waitFor(() => {
      expect(bridge.writes).toHaveLength(2);
    });
    act(() => {
      chooseLanguage('fr-CA');
    });
    act(() => {
      result.current.commands.register();
      result.current.commands.png();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(4);
    });
    const registers = bridge.writes
      .filter((write) => write.name.endsWith('.md'))
      .map((write) => write.text);
    expect(registers).toEqual([
      renderRegister(sampleModel, 'en-CA'),
      renderRegister(sampleModel, 'fr-CA'),
    ]);
    expect(registers[0]).not.toBe(registers[1]);
    expect(draw.mock.calls.map((call) => call[2])).toEqual(['en-CA', 'fr-CA']);
  });

  it('compiles the render projection and writes the PDF as binary content', async () => {
    const bridge = specBridge();
    const bytes = new Uint8Array([37, 80, 68, 70, 45]);
    const compile = vi.fn<RenderExports['compile']>(() =>
      Promise.resolve(Result.succeed(bytes)),
    );
    const result = session(bridge, specRenders({ compile }));

    act(() => {
      result.current.commands.pdf();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(compile).toHaveBeenCalledWith(
      renderTypst(sampleModel, 'en-CA').typst,
      {
        wasm: new Uint8Array(),
        fonts: [],
      },
    );
    expect(bridge.writes[0]).toMatchObject({ name: 'model.pdf', text: '' });
    expect(bridge.writes[0].bytes).toEqual(bytes);
  });

  it('reports the characters a written PDF shows as boxes', async () => {
    const fonts = typstFontAssets((reason) => {
      throw new Error(reason);
    }).map((face) => new Uint8Array(readFileSync(face.from)));
    modelStore.setState(
      openedState({
        ...sampleModel,
        metadata: { ...sampleModel.metadata, title: '\u6f22 Shop' },
      }),
      true,
    );
    const bridge = specBridge();
    const result = session(
      bridge,
      specRenders({
        pdfAssets: () =>
          Promise.resolve(Result.succeed({ wasm: new Uint8Array(), fonts })),
      }),
    );

    act(() => {
      result.current.commands.pdf();
    });

    await waitFor(() => {
      expect(result.current.notice).toBeDefined();
    });
    expect(bridge.writes).toHaveLength(1);
    expect(worded(result.current.notice)).toEqual({
      headline: activeTranslator().t('reports.undrawn', {
        count: 1,
        characters: '\u6f22',
      }),
      details: [],
    });
  });

  it('draws the diagram on screen and writes the PNG as binary content', async () => {
    const bridge = specBridge();
    const draw = vi.fn<RenderExports['draw']>(() =>
      Promise.resolve(
        Result.succeed({
          png: pngSignature,
          width: 2,
          height: 1,
          unplaced: [],
          undrawn: [],
        }),
      ),
    );
    const result = session(bridge, specRenders({ draw }));

    act(() => {
      result.current.commands.png();
    });

    await waitFor(() => {
      expect(bridge.writes).toHaveLength(1);
    });
    expect(draw).toHaveBeenCalledWith(
      sampleModel.diagrams[0],
      sampleModel,
      'en-CA',
      { assets: { wasm: new Uint8Array(), fonts: [] } },
    );
    expect(bridge.writes[0]).toMatchObject({ name: 'model.png', text: '' });
    expect(bridge.writes[0].bytes).toEqual(pngSignature);
  });

  it.each([
    ResvgFailure.Refused({ sentence: 'no long edge' }),
    ResvgFailure.Unusable({ sentence: 'unreachable' }),
  ])(
    'reports a rasterizer refusal and writes nothing, $_tag',
    async (failure) => {
      const bridge = specBridge();
      const result = session(
        bridge,
        specRenders({ draw: () => Promise.resolve(Result.fail(failure)) }),
      );

      act(() => {
        result.current.commands.png();
      });

      await waitFor(() => {
        expect(refused(result.current.notice)).toBe(true);
      });
      expect(worded(result.current.notice)?.details).toEqual([
        failure.sentence,
      ]);
      expect(bridge.writes).toEqual([]);
    },
  );

  it('reports a build holding no face to letter the drawing in, and writes nothing', async () => {
    const bridge = specBridge();
    const draw = vi.fn<RenderExports['draw']>();
    const result = session(
      bridge,
      specRenders({
        draw,
        pngAssets: () =>
          Promise.resolve(
            Result.fail(AssetFailure.FaceMissing({ face: drawingFace })),
          ),
      }),
    );

    act(() => {
      result.current.commands.png();
    });

    await waitFor(() => {
      expect(refused(result.current.notice)).toBe(true);
    });
    expect(worded(result.current.notice)?.details.join(' ')).toContain(
      drawingFace,
    );
    expect(draw).not.toHaveBeenCalled();
    expect(bridge.writes).toEqual([]);
  });

  it('writes no SVG from a model holding no diagram', () => {
    modelStore.setState(openedState({ ...sampleModel, diagrams: [] }), true);
    const bridge = specBridge();
    const result = session(bridge);

    act(() => {
      result.current.commands.diagram();
    });

    expect(bridge.writes).toEqual([]);
  });

  it('draws no PNG from a model holding no diagram', async () => {
    modelStore.setState(openedState({ ...sampleModel, diagrams: [] }), true);
    const bridge = specBridge();
    const draw = vi.fn<RenderExports['draw']>();
    const result = session(bridge, specRenders({ draw }));

    act(() => {
      result.current.commands.png();
    });

    await waitFor(() => {
      expect(draw).not.toHaveBeenCalled();
    });
    expect(bridge.writes).toEqual([]);
  });

  it.each(['png', 'diagram'] as const)(
    'reports the endpoints the %s export left out of the drawing, and still writes it',
    async (command) => {
      modelStore.setState(openedState(unplacedModel), true);
      const bridge = specBridge();
      const result = session(bridge);

      act(() => {
        if (command === 'png') {
          result.current.commands.png();
        } else {
          result.current.commands.diagram();
        }
      });

      await waitFor(() => {
        expect(result.current.notice).toBeDefined();
      });
      expect(bridge.writes).toHaveLength(1);
      expect(refused(result.current.notice)).toBe(false);
      const details = worded(result.current.notice)?.details ?? [];
      expect(details).toHaveLength(1);
      expect(details[0]).toContain('flow-2');
      expect(details[0]).toContain('flow-1');
    },
  );

  it('reports the characters a written PNG shows as boxes, beside a flow it left out', async () => {
    const { t } = activeTranslator();
    const line = t('reports.undrawn', {
      count: 2,
      characters: '\u6f22 \u2713',
    });
    expect(await noticeOfBoxes([])).toEqual({ headline: line, details: [] });
    const both = await noticeOfBoxes([
      {
        flow: elementId('flow-2'),
        side: 'target',
        element: elementId('flow-1'),
      },
    ]);
    expect(both?.headline).toBe(t('reports.unplaced'));
    expect(both?.details.at(-1)).toBe(line);
  });

  it('reports a compiler refusal and writes nothing', async () => {
    const bridge = specBridge();
    const result = session(
      bridge,
      specRenders({
        compile: () =>
          Promise.resolve(
            Result.fail(
              PdfFailure.Refused({ sentences: ['unknown function: nope'] }),
            ),
          ),
      }),
    );

    act(() => {
      result.current.commands.pdf();
    });

    await waitFor(() => {
      expect(refused(result.current.notice)).toBe(true);
      expect(worded(result.current.notice)?.details).toEqual([
        'unknown function: nope',
      ]);
    });
    expect(bridge.writes).toEqual([]);
  });

  it('reports unavailable assets before it asks the compiler', async () => {
    const bridge = specBridge();
    const compile = vi.fn<RenderExports['compile']>();
    const result = session(
      bridge,
      specRenders({
        compile,
        pdfAssets: () =>
          Promise.resolve(
            Result.fail(AssetFailure.Unavailable({ reason: 'offline' })),
          ),
      }),
    );

    act(() => {
      result.current.commands.pdf();
    });

    await waitFor(() => {
      expect(refused(result.current.notice)).toBe(true);
      expect(worded(result.current.notice)?.details).toEqual(['offline']);
    });
    expect(compile).not.toHaveBeenCalled();
    expect(bridge.writes).toEqual([]);
  });

  it('reports an absent PDF document and writes nothing', async () => {
    const bridge = specBridge();
    const result = session(
      bridge,
      specRenders({
        compile: () => Promise.resolve(Result.fail(PdfFailure.NoDocument())),
      }),
    );

    act(() => {
      result.current.commands.pdf();
    });

    await waitFor(() => {
      expect(refused(result.current.notice)).toBe(true);
      expect(worded(result.current.notice)?.details).toEqual([]);
    });
    expect(bridge.writes).toEqual([]);
  });

  it('heads each refusal apart, whatever the details it carries', async () => {
    const headlines = [
      await headlineOf(
        (commands) => {
          commands.pdf();
        },
        specRenders({
          compile: () =>
            Promise.resolve(
              Result.fail(PdfFailure.Refused({ sentences: ['offline'] })),
            ),
        }),
      ),
      await headlineOf(
        (commands) => {
          commands.pdf();
        },
        specRenders({
          compile: () => Promise.resolve(Result.fail(PdfFailure.NoDocument())),
        }),
      ),
      await headlineOf(
        (commands) => {
          commands.pdf();
        },
        specRenders({ pdfAssets: unavailable }),
      ),
      await headlineOf(
        (commands) => {
          commands.png();
        },
        specRenders({ pngAssets: unavailable }),
      ),
      await headlineOf(
        (commands) => {
          commands.png();
        },
        specRenders({
          draw: () =>
            Promise.resolve(
              Result.fail(ResvgFailure.Refused({ sentence: 'offline' })),
            ),
        }),
      ),
      await headlineOf(
        (commands) => {
          commands.register();
        },
        specRenders(),
        specBridge({ save: SaveOutcome.Refused({ reason: 'offline' }) }),
      ),
    ];

    expect(headlines).not.toContain('');
    expect(new Set(headlines).size).toBe(headlines.length);
  });

  it('reports a refused write and lets the report be dismissed', async () => {
    const bridge = specBridge({
      save: SaveOutcome.Refused({ reason: 'NotAllowedError' }),
    });
    const result = session(bridge);

    act(() => {
      result.current.commands.register();
    });

    await waitFor(() => {
      expect(refused(result.current.notice)).toBe(true);
      expect(worded(result.current.notice)?.details).toEqual([
        'NotAllowedError',
      ]);
    });
    act(() => {
      result.current.dismissNotice();
    });
    expect(result.current.notice).toBeUndefined();
  });

  it('puts an informational report away on Dismiss and on the next selection, and at no clock', async () => {
    modelStore.setState(openedState(unplacedModel), true);
    const bridge = specBridge();
    const result = session(bridge);
    const exported = async (): Promise<void> => {
      act(() => {
        result.current.commands.diagram();
      });
      await waitFor(() => {
        expect(refused(result.current.notice)).toBe(false);
      });
    };

    await exported();
    act(() => {
      result.current.dismissNotice();
    });
    expect(result.current.notice).toBeUndefined();

    await exported();
    vi.useFakeTimers();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current.notice).toBeDefined();

    act(() => {
      dispatch(Action.Select({ elementIds: [selectableElement] }));
    });
    expect(result.current.notice).toBeUndefined();
  });

  it('keeps a refusal through a selection, and clears it on Dismiss', async () => {
    const bridge = specBridge({
      save: SaveOutcome.Refused({ reason: 'NotAllowedError' }),
    });
    const result = session(bridge);

    act(() => {
      result.current.commands.register();
    });
    await waitFor(() => {
      expect(refused(result.current.notice)).toBe(true);
    });

    act(() => {
      dispatch(Action.Select({ elementIds: [selectableElement] }));
    });
    expect(refused(result.current.notice)).toBe(true);

    act(() => {
      result.current.dismissNotice();
    });
    expect(result.current.notice).toBeUndefined();
  });

  it('says nothing when the export picker is cancelled', async () => {
    const bridge = specBridge();
    vi.spyOn(bridge, 'exportFile')
      .mockResolvedValueOnce(SaveOutcome.Refused({ reason: 'NotAllowedError' }))
      .mockResolvedValueOnce(SaveOutcome.Cancelled());
    const result = session(bridge);

    act(() => {
      result.current.commands.register();
    });
    await waitFor(() => {
      expect(result.current.notice).toBeDefined();
    });

    act(() => {
      result.current.commands.register();
    });
    await waitFor(() => {
      expect(result.current.notice).toBeUndefined();
    });
  });

  it('uses Untitled when the model has no open file', async () => {
    modelStore.setState(initialState(sampleModel), true);
    const bridge = specBridge();
    const result = session(bridge);

    act(() => {
      result.current.commands.register();
    });

    await waitFor(() => {
      expect(bridge.writes[0]?.name).toBe('Untitled.md');
    });
  });

  describe('with several diagrams', () => {
    it.each(['diagram', 'png'] as const)(
      'names the %s export after the open diagram, cleaned for a file name',
      async (command) => {
        modelStore.setState(
          {
            ...openedState(severalDiagrams('Pay / refund: "v2"')),
            activeDiagram: diagramId('other'),
          },
          true,
        );
        const bridge = specBridge();
        const result = session(bridge);

        act(() => {
          result.current.commands[command]();
        });

        await waitFor(() => {
          expect(bridge.writes).toHaveLength(1);
        });
        expect(bridge.writes[0].name).toBe(
          `model - Pay _ refund_ _v2_.${command === 'png' ? 'png' : 'svg'}`,
        );
      },
    );

    it('names an empty title the untitled diagram and leaves whole-model exports alone', async () => {
      modelStore.setState(
        {
          ...openedState(severalDiagrams('')),
          activeDiagram: diagramId('other'),
        },
        true,
      );
      const bridge = specBridge();
      const result = session(bridge);

      act(() => {
        result.current.commands.diagram();
        result.current.commands.register();
      });

      await waitFor(() => {
        expect(bridge.writes).toHaveLength(2);
      });
      expect(bridge.writes.map((write) => write.name)).toEqual([
        'model - Untitled diagram.svg',
        'model.md',
      ]);
    });
  });
});
