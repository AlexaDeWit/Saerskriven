import {
  readLimits,
  writeThrough,
  type FormatName,
  type WriteResult,
} from '@saerskriven/formats';
import type { Model } from '@saerskriven/model';
import { Result } from 'effect';
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type { FileCommands } from '../commands/surface.js';
import { activeTranslator } from '../messages/locale.js';
import { Action } from '../store/actions.js';
import { holdsUnsavedWork } from '../store/selectors.js';
import { nameOf, type State } from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import { browserStoreSync, type StoreSync } from '../store/sync.js';
import { browserFileBridge } from './browser-bridge.js';
import { convertible } from './capabilities.js';
import {
  browserRenderExports,
  useExportCommands,
  type RenderExports,
} from './export-commands.js';
import type { ExportNotice } from './export-notice.js';
import { useRecentFiles, type RecentFiles } from './recent-files.js';
import {
  browserShareLinks,
  linkLanding,
  useShareLink,
  type LinkRead,
  type ShareLinks,
} from './share-link.js';
import type { ShareNotice } from './share-notice.js';
import {
  OpenOutcome,
  SaveOutcome,
  type ChosenFile,
  type FileBridge,
  type FileResult,
} from './bridge.js';
import {
  formatOf,
  formatOfName,
  formatsFrom,
  linkReport,
  openReport,
  openedBy,
  proposedName,
  saveReport,
  saveTarget,
  saveTypes,
  savedBy,
  type LossReport,
  type SaveTarget,
} from './session.js';

type PlannedSave = {
  readonly model: Model;
  readonly target: SaveTarget;
  readonly written: WriteResult;
};

type ShownReport = {
  readonly report: LossReport | undefined;
  readonly sequence: number;
};

const noReport: ShownReport = { report: undefined, sequence: 0 };

const nativeFormat: FormatName = 'saerskriven-yaml';

/**
 * File commands, export commands, notices, and menu questions.
 * `reportSequence` moves each time `report` is replaced, so a component keyed
 * on it draws every report as new nodes. `recent` is the recent list, and
 * nothing where the platform keeps no reference to a file. `offersConvert`
 * holds from opening a file whose format leaves something off until the
 * offer is dismissed or taken, another file replaces it, or a save lands the
 * model in a format that keeps everything.
 */
export type FileSession = {
  readonly commands: FileCommands;
  readonly recent: RecentFiles | undefined;
  readonly report: LossReport | undefined;
  readonly reportSequence: number;
  readonly opening: boolean;
  readonly closing: boolean;
  readonly choosing: boolean;
  readonly asksFormat: boolean;
  readonly offersConvert: boolean;
  readonly exportNotice: ExportNotice | undefined;
  readonly shareNotice: ShareNotice | undefined;
  readonly linking: boolean;
  readonly confirmLink: () => void;
  readonly cancelLink: () => void;
  readonly attachPicker: (input: HTMLInputElement | null) => void;
  readonly dismissReport: () => void;
  readonly dismissConvert: () => void;
  readonly dismissExportNotice: () => void;
  readonly dismissShareNotice: () => void;
  readonly receive: (chosen: ChosenFile | undefined) => Promise<void>;
  readonly confirmOpen: () => void;
  readonly cancelOpen: () => void;
  readonly confirmClose: () => void;
  readonly cancelClose: () => void;
  readonly chooseFormat: (format: FormatName) => void;
  readonly cancelChoice: () => void;
};

/**
 * The file session: it settles handle ownership before synchronously
 * dispatching an open or a save, and following another tab's result releases
 * the handle and puts away the report and every question. A Save with no file
 * to write back to runs Save as wherever the platform can ask where. A shared
 * link lands as an import, releasing the handle first. Convert makes the open
 * file a Saerskriven model under its own stem and asks where to save it,
 * starting beside the file, and lets go of the file whatever the answer, so
 * no Save writes Saerskriven YAML over it.
 */
export function useFileSession(
  bridge: FileBridge = browserFileBridge,
  renders: RenderExports = browserRenderExports,
  sync: Pick<StoreSync, 'watch'> = browserStoreSync,
  links: ShareLinks = browserShareLinks,
): FileSession {
  const [{ report, sequence: reportSequence }, setReport] = useReducer(
    replacedReport,
    noReport,
  );
  const [opening, setOpening] = useState(false);
  const [closing, setClosing] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [offersConvert, setOffersConvert] = useState(false);
  const picker = useRef<HTMLInputElement | null>(null);
  const exporter = useExportCommands(bridge, renders);
  const exportCommands = exporter.commands;

  const landLink = useCallback(
    (read: LinkRead): void => {
      bridge.release();
      setOffersConvert(false);
      dispatch(linkLanding(read, untitledFileStem()));
      setReport(linkReport(read.model, read.divergences));
    },
    [bridge],
  );
  const link = useShareLink(links, landLink);
  const { cancel: cancelLink, share, shareDiagram } = link;

  const attachPicker = useCallback((input: HTMLInputElement | null): void => {
    picker.current = input;
  }, []);

  const closeFile = useCallback((): void => {
    setClosing(false);
    setReport(undefined);
    setOffersConvert(false);
    if (Result.isSuccess(dispatch(Action.Closed()))) {
      bridge.release();
    }
  }, [bridge]);

  const applyOpen = useCallback((result: FileResult<OpenOutcome>): void => {
    const action = openedBy(result.outcome, untitledFileStem());
    if (action === undefined) {
      result.settle('unchanged');
      return;
    }
    if (!result.settle(Action.$is('Opened')(action))) {
      return;
    }
    dispatch(action);
    if (Action.$is('Opened')(action) || Action.$is('Imported')(action)) {
      setReport(openReport(action));
      setOffersConvert(convertible(modelStore.getState()));
    }
  }, []);

  const recent = useRecentFiles(bridge, applyOpen);
  const cancelRecent = recent.cancel;

  useEffect(
    () =>
      sync.watch((state) => {
        dispatch(Action.Followed({ state }));
        bridge.release();
        setReport(undefined);
        setOffersConvert(false);
        setOpening(false);
        setClosing(false);
        setChoosing(false);
        cancelLink();
        cancelRecent();
      }),
    [bridge, cancelLink, cancelRecent, sync],
  );

  const openFile = useCallback(async (): Promise<void> => {
    setOpening(false);
    const result = await bridge.open(readLimits.maxTextBytes);
    if (OpenOutcome.$is('NoPicker')(result.outcome)) {
      if (result.settle('unchanged')) {
        picker.current?.click();
      }
      return;
    }
    applyOpen(result);
  }, [applyOpen, bridge]);

  const land = useCallback(
    (result: FileResult<SaveOutcome>, planned: PlannedSave): void => {
      const action = savedBy(result.outcome, planned.target.source);
      if (action === undefined || !result.settle(true)) {
        return;
      }
      dispatch(action);
      if (!convertible(modelStore.getState())) {
        setOffersConvert(false);
      }
      if (SaveOutcome.$is('Written')(result.outcome)) {
        setReport(saveReport(planned.model, planned.written.divergences));
      }
    },
    [],
  );

  const chooseFormat = useCallback(
    (format: FormatName): void => {
      const settle = async (): Promise<void> => {
        setChoosing(false);
        setReport(undefined);
        const planned = planSave(modelStore.getState(), format);
        land(
          await bridge.saveAs(
            planned.target.name,
            saveTypes([format]),
            () => planned.written.output,
          ),
          planned,
        );
      };
      void settle();
    },
    [bridge, land],
  );

  const commands = useMemo<FileCommands>(() => {
    const store = async (): Promise<void> => {
      setReport(undefined);
      const state = modelStore.getState();
      const planned = planSave(state, formatOf(state.file));
      land(
        await bridge.save(planned.target.name, planned.written.output),
        planned,
      );
    };

    const askWhere = async (): Promise<void> => {
      setReport(undefined);
      const state = modelStore.getState();
      const current = formatOf(state.file);
      let planned = planSave(state, current);
      const outcome = await bridge.saveAs(
        planned.target.name,
        saveTypes(formatsFrom(current)),
        (chosen) => {
          const format = formatOfName(chosen) ?? current;
          if (format !== planned.target.source.format) {
            planned = planSave(state, format);
          }
          return planned.written.output;
        },
      );
      land(outcome, planned);
    };

    const convert = async (): Promise<void> => {
      setOffersConvert(false);
      const state = modelStore.getState();
      if (!convertible(state)) {
        return;
      }
      setReport(undefined);
      const untitled = untitledFileStem();
      dispatch(
        Action.Converted({
          name: proposedName(
            nameOf(state.file, untitled),
            nativeFormat,
            untitled,
          ),
        }),
      );
      const planned = planSave(modelStore.getState(), nativeFormat);
      const result = await bridge.saveAs(
        planned.target.name,
        saveTypes([nativeFormat]),
        () => planned.written.output,
        true,
      );
      if (savedBy(result.outcome, planned.target.source) === undefined) {
        result.settle(true);
        return;
      }
      land(result, planned);
    };

    return {
      open: () => {
        if (holdsUnsavedWork(modelStore.getState())) {
          setOpening(true);
          return;
        }
        void openFile();
      },
      save: () => {
        if (bridge.asksWhere() && !bridge.writesBack()) {
          void askWhere();
          return;
        }
        void store();
      },
      saveAs: () => {
        if (bridge.asksWhere()) {
          void askWhere();
          return;
        }
        setChoosing(true);
      },
      convert: () => {
        void convert();
      },
      exportDiagram: () => {
        exportCommands.diagram();
      },
      exportRegister: () => {
        exportCommands.register();
      },
      exportCompleteMarkdown: () => {
        exportCommands.register(true);
      },
      exportTypst: () => {
        exportCommands.typst();
      },
      exportPdf: () => {
        exportCommands.pdf();
      },
      exportPng: () => {
        exportCommands.png();
      },
      share,
      shareDiagram,
      close: () => {
        if (holdsUnsavedWork(modelStore.getState())) {
          setClosing(true);
          return;
        }
        closeFile();
      },
    };
  }, [bridge, closeFile, exportCommands, land, openFile, share, shareDiagram]);

  const receive = useCallback(
    async (chosen: ChosenFile | undefined): Promise<void> => {
      if (chosen !== undefined) {
        applyOpen(await bridge.received(chosen, readLimits.maxTextBytes));
      }
    },
    [applyOpen, bridge],
  );

  const dismissReport = useCallback((): void => {
    setReport(undefined);
  }, []);

  const dismissConvert = useCallback((): void => {
    setOffersConvert(false);
  }, []);

  const cancelOpen = useCallback((): void => {
    setOpening(false);
  }, []);

  const cancelClose = useCallback((): void => {
    setClosing(false);
  }, []);

  const cancelChoice = useCallback((): void => {
    setChoosing(false);
  }, []);

  return useMemo(
    () => ({
      commands,
      recent: bridge.keepsRecent() ? recent : undefined,
      report,
      reportSequence,
      opening,
      closing,
      choosing,
      asksFormat: !bridge.asksWhere(),
      offersConvert,
      exportNotice: exporter.notice,
      shareNotice: link.notice,
      linking: link.asking,
      confirmLink: link.confirm,
      cancelLink,
      attachPicker,
      dismissReport,
      dismissConvert,
      dismissExportNotice: exporter.dismissNotice,
      dismissShareNotice: link.dismissNotice,
      receive,
      confirmOpen: () => {
        void openFile();
      },
      cancelOpen,
      confirmClose: closeFile,
      cancelClose,
      chooseFormat,
      cancelChoice,
    }),
    [
      attachPicker,
      bridge,
      cancelChoice,
      cancelClose,
      cancelLink,
      cancelOpen,
      chooseFormat,
      choosing,
      closeFile,
      closing,
      commands,
      dismissConvert,
      dismissReport,
      exporter,
      link,
      offersConvert,
      opening,
      openFile,
      receive,
      recent,
      report,
      reportSequence,
    ],
  );
}

function replacedReport(
  shown: ShownReport,
  report: LossReport | undefined,
): ShownReport {
  return report === undefined && shown.report === undefined
    ? shown
    : { report, sequence: shown.sequence + 1 };
}

function untitledFileStem(): string {
  return activeTranslator().t('defaults.untitled-file');
}

function planSave(state: State, format: FormatName): PlannedSave {
  const target = saveTarget(state.file, format, untitledFileStem());
  return {
    model: state.present,
    target,
    written: writeThrough(state.present, target.source),
  };
}
