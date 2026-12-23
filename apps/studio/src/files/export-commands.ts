import type { Locale } from '@saerskriven/i18n';
import type { Diagram } from '@saerskriven/model';
import {
  renderRegister,
  renderSvg,
  renderTypst,
  undrawnCharacters,
  type SvgDocument,
} from '@saerskriven/render';
import {
  compilePdf,
  PdfFailure,
  type PdfAssets,
} from '@saerskriven/render/pdf';
import {
  renderPng,
  ResvgFailure,
  type PngImage,
} from '@saerskriven/render/png';
import type { ResvgAssets } from '@saerskriven/render/resvg';
import { Result } from 'effect';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AssetFailure } from '../asset-failure.js';
import { activeLocale, activeTranslator } from '../messages/locale.js';
import { activeDiagram, severalDiagrams } from '../store/selectors.js';
import type { FileLifecycle, State } from '../store/state.js';
import { modelStore, onCanvasOrPanelChange } from '../store/store.js';
import { SaveOutcome, type FileBridge, type SaveFileType } from './bridge.js';
import { browserFileBridge } from './browser-bridge.js';
import { ExportNotice, isRefusal } from './export-notice.js';
import { loadPdfAssets, loadPngAssets } from './render-assets.js';
import { fileTitle, proposedExportName } from './session.js';

type UnplacedFlow = SvgDocument['unplaced'][number];

type LeftOut = {
  readonly unplaced: readonly UnplacedFlow[];
  readonly undrawn: readonly string[];
};

const nothingLeft: LeftOut = { unplaced: [], undrawn: [] };

type ExportFile = {
  readonly extension: string;
  readonly description:
    | 'reports.svg-file'
    | 'reports.png-file'
    | 'reports.markdown-file'
    | 'reports.typst-file'
    | 'reports.pdf-file';
  readonly accept: SaveFileType['accept'];
};

type Produced = {
  readonly content: Uint8Array;
  readonly left: LeftOut;
  readonly diagramTitle?: string;
};

const exportFiles = {
  svg: {
    extension: '.svg',
    description: 'reports.svg-file',
    accept: { 'image/svg+xml': ['.svg'] },
  },
  png: {
    extension: '.png',
    description: 'reports.png-file',
    accept: { 'image/png': ['.png'] },
  },
  markdown: {
    extension: '.md',
    description: 'reports.markdown-file',
    accept: { 'text/markdown': ['.md'] },
  },
  typst: {
    extension: '.typ',
    description: 'reports.typst-file',
    accept: { 'text/plain': ['.typ'] },
  },
  pdf: {
    extension: '.pdf',
    description: 'reports.pdf-file',
    accept: { 'application/pdf': ['.pdf'] },
  },
} as const satisfies Record<string, ExportFile>;

type ExportCommands = {
  diagram(): void;
  register(includeDiagrams?: boolean): void;
  typst(): void;
  pdf(): void;
  png(): void;
};

/** The asset loaders and projections the PDF and PNG exports run, which a spec replaces. */
export type RenderExports = {
  readonly pdfAssets: () => Promise<Result.Result<PdfAssets, AssetFailure>>;
  readonly compile: typeof compilePdf;
  readonly pngAssets: () => Promise<Result.Result<ResvgAssets, AssetFailure>>;
  readonly draw: typeof renderPng;
};

/** The PDF and PNG services used by the browser application. */
export const browserRenderExports: RenderExports = {
  pdfAssets: loadPdfAssets,
  compile: compilePdf,
  pngAssets: loadPngAssets,
  draw: renderPng,
};

/**
 * The export commands and the report their last run produced. A refusal
 * stands until dismissed or replaced, and any other report also goes at the
 * next canvas or panel change.
 */
export function useExportCommands(
  bridge: FileBridge = browserFileBridge,
  renders: RenderExports = browserRenderExports,
): {
  readonly commands: ExportCommands;
  readonly notice: ExportNotice | undefined;
  readonly dismissNotice: () => void;
} {
  const [notice, setNotice] = useState<ExportNotice | undefined>(undefined);

  const place = useCallback(
    async (
      sourceFile: FileLifecycle,
      file: ExportFile,
      content: string | Uint8Array,
      left: LeftOut = nothingLeft,
      diagramTitle?: string,
    ): Promise<void> => {
      const { t } = activeTranslator();
      const outcome = await bridge.exportFile(
        proposedExportName(
          sourceFile,
          file.extension,
          t('defaults.untitled-model'),
          diagramTitle,
        ),
        { description: t(file.description), accept: file.accept },
        content,
      );
      setNotice(noticeFrom(outcome, left));
    },
    [bridge],
  );

  const produce = useCallback(
    (
      file: ExportFile,
      make: (
        state: State,
      ) => Promise<Result.Result<Produced, ExportNotice> | undefined>,
    ): void => {
      const run = async (): Promise<void> => {
        setNotice(undefined);
        const state = modelStore.getState();
        const made = await make(state);
        if (made === undefined) {
          return;
        }
        if (Result.isFailure(made)) {
          setNotice(made.failure);
          return;
        }
        await place(
          state.file,
          file,
          made.success.content,
          made.success.left,
          made.success.diagramTitle,
        );
      };
      void run();
    },
    [place],
  );

  const commands = useMemo<ExportCommands>(
    () => ({
      diagram: () => {
        const state = modelStore.getState();
        const diagram = activeDiagram(state);
        if (diagram === undefined) {
          return;
        }
        const projection = renderSvg(diagram, state.present, activeLocale());
        void place(
          state.file,
          exportFiles.svg,
          projection.svg,
          { unplaced: projection.unplaced, undrawn: [] },
          fileTitleOf(state, diagram),
        );
      },
      register: (includeDiagrams = false) => {
        const state = modelStore.getState();
        void place(
          state.file,
          exportFiles.markdown,
          renderRegister(state.present, activeLocale(), { includeDiagrams }),
        );
      },
      typst: () => {
        const state = modelStore.getState();
        const projection = renderTypst(state.present, activeLocale());
        void place(state.file, exportFiles.typst, projection.typst, {
          unplaced: projection.unplaced,
          undrawn: [],
        });
      },
      pdf: () => {
        produce(exportFiles.pdf, (state) =>
          compiled(state, activeLocale(), renders),
        );
      },
      png: () => {
        produce(exportFiles.png, (state) =>
          drawn(state, activeLocale(), renders),
        );
      },
    }),
    [place, produce, renders],
  );

  const dismissNotice = useCallback((): void => {
    setNotice(undefined);
  }, []);

  useEffect(
    () =>
      onCanvasOrPanelChange(() => {
        setNotice((current) =>
          current !== undefined && isRefusal(current) ? current : undefined,
        );
      }),
    [],
  );

  return useMemo(
    () => ({
      commands,
      notice,
      dismissNotice,
    }),
    [commands, dismissNotice, notice],
  );
}

async function compiled(
  state: State,
  locale: Locale,
  renders: RenderExports,
): Promise<Result.Result<Produced, ExportNotice>> {
  const projection = renderTypst(state.present, locale);
  const assets = await renders.pdfAssets();
  if (Result.isFailure(assets)) {
    return Result.fail(assetNotice(assets.failure, 'compiler'));
  }
  return Result.mapBoth(
    await renders.compile(projection.typst, assets.success),
    {
      onFailure: compileNotice,
      onSuccess: (pdf) => ({
        content: new Uint8Array(pdf),
        left: {
          unplaced: projection.unplaced,
          undrawn: undrawnCharacters(projection.typst, assets.success.fonts),
        },
      }),
    },
  );
}

async function drawn(
  state: State,
  locale: Locale,
  renders: RenderExports,
): Promise<Result.Result<Produced, ExportNotice> | undefined> {
  const diagram = activeDiagram(state);
  if (diagram === undefined) {
    return undefined;
  }
  const assets = await renders.pngAssets();
  if (Result.isFailure(assets)) {
    return Result.fail(assetNotice(assets.failure, 'rasterizer'));
  }
  return Result.mapBoth(
    await renders.draw(diagram, state.present, locale, {
      assets: assets.success,
    }),
    {
      onFailure: rasterNotice,
      onSuccess: (image: PngImage) => ({
        content: image.png,
        left: { unplaced: image.unplaced, undrawn: image.undrawn },
        diagramTitle: fileTitleOf(state, diagram),
      }),
    },
  );
}

function fileTitleOf(state: State, diagram: Diagram): string | undefined {
  return severalDiagrams(state)
    ? fileTitle(
        diagram.title,
        activeTranslator().t('defaults.untitled-diagram'),
      )
    : undefined;
}

function noticeFrom(
  outcome: SaveOutcome,
  left: LeftOut,
): ExportNotice | undefined {
  return SaveOutcome.$match(outcome, {
    Written: () =>
      left.unplaced.length > 0 || left.undrawn.length > 0
        ? ExportNotice.Incomplete(left)
        : undefined,
    Cancelled: () => undefined,
    Refused: ({ reason }) => ExportNotice.WriteRefused({ reason }),
  });
}

function assetNotice(
  failure: AssetFailure,
  reader: 'compiler' | 'rasterizer',
): ExportNotice {
  return ExportNotice.AssetsUnavailable({ reader, failure });
}

function compileNotice(failure: PdfFailure): ExportNotice {
  return PdfFailure.$match(failure, {
    Refused: ({ sentences }) => ExportNotice.CompileRefused({ sentences }),
    NoDocument: () => ExportNotice.NoPdf(),
  });
}

function rasterNotice(failure: ResvgFailure): ExportNotice {
  return ExportNotice.DrawRefused({
    sentence: ResvgFailure.$match(failure, {
      Refused: ({ sentence }) => sentence,
      Unusable: ({ sentence }) => sentence,
    }),
  });
}
