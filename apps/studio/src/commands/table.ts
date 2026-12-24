import { accentParts, type Accent } from '@saerskriven/model';
import { announce } from '../canvas/announcements.js';
import { arrangeSelected } from '../canvas/arrangement.js';
import { startBendInsertion } from '../canvas/bend-insertion.js';
import {
  copySelected,
  duplicateSelected,
  pasteSelected,
} from '../canvas/clipboard.js';
import { openAddExisting } from '../canvas/add-existing.js';
import { convertible } from '../files/capabilities.js';
import { mergeable, openMergeInto } from '../canvas/merge-into.js';
import { startFlow } from '../canvas/connecting.js';
import {
  beginRenamingDiagram,
  createDiagram,
  deleteActiveDiagram,
  moveActiveDiagram,
  stepDiagram,
} from '../canvas/diagrams.js';
import {
  accentSelected,
  removeSelected,
  removeSelectedFromModel,
  renameSelected,
  reverseSelectedFlow,
  selectAll,
  toggleBoundaryShape,
  toggleFlowDirection,
} from '../canvas/edits.js';
import { openSelectionControl } from '../canvas/selection-control.js';
import { toggleSnap } from '../canvas/snap.js';
import { selectTool, type Tool } from '../canvas/tools.js';
import {
  focusThreatPanel,
  stepHistory,
  toggleModelPanel,
} from '../panel/panel-focus.js';
import { openThreatRegister } from '../panel/threat-register-state.js';
import { Action } from '../store/actions.js';
import { severalDiagrams } from '../store/selectors.js';
import type { State } from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  bare,
  character,
  escapeChord,
  mod,
  modShift,
  shift,
  type ShortcutEntry,
} from './shortcuts.js';
import type { Situation } from './situations.js';
import type { CommandSurface, FileCommands, ViewCommands } from './surface.js';

/** One registered command, before its id narrows to a known one. */
export type CommandEntry = Omit<ShortcutEntry, 'when'> & {
  readonly situation: Situation;
  readonly inTextFields: boolean;
  readonly available?: (state: State) => boolean;
  readonly run: (surface: CommandSurface) => void;
};

type Built<Id extends string> = CommandEntry & { readonly id: Id };

const command = <const Id extends string>({
  inTextFields = false,
  ...entry
}: Omit<Built<Id>, 'inTextFields'> & {
  readonly inTextFields?: boolean;
}): Built<Id> => ({ ...entry, inTextFields });

const editCommand = <const Id extends string>(
  entry: Pick<Built<Id>, 'id' | 'label' | 'shortcuts' | 'run'> & {
    readonly situation?: Situation;
  },
): Built<Id> => command({ situation: 'element', ...entry });

const fileCommand = <const Id extends string>({
  operation,
  ...entry
}: Pick<Built<Id>, 'id' | 'label' | 'shortcuts' | 'available'> & {
  readonly inTextFields?: boolean;
  readonly operation: keyof FileCommands;
}): Built<Id> =>
  command({
    ...entry,
    situation: 'anywhere',
    run: (surface) => {
      surface.files[operation]();
    },
  });

const viewCommand = <const Id extends string>({
  operation,
  ...entry
}: Pick<Built<Id>, 'id' | 'label' | 'shortcuts'> & {
  readonly situation?: Situation;
  readonly operation: keyof ViewCommands;
}): Built<Id> =>
  command({
    situation: 'diagram',
    ...entry,
    run: (surface) => {
      surface.view[operation]();
    },
  });

const toolCommand = <const Id extends string>({
  tool,
  ...entry
}: Pick<Built<Id>, 'id' | 'label' | 'shortcuts'> & {
  readonly tool: Tool;
}): Built<Id> =>
  command({
    ...entry,
    situation: 'tools',
    run: () => {
      selectTool(tool);
    },
  });

const accentCommand = <const Id extends string>({
  id,
  accent,
}: Pick<Built<Id>, 'id'> & {
  readonly accent: Accent | undefined;
}): Built<Id> =>
  command({
    id,
    label:
      accent === undefined
        ? 'commands.label-accent-none'
        : {
            id: accentParts[accent].strong
              ? 'commands.label-accent-strong'
              : 'commands.label-accent-light',
            slot: accentParts[accent].slot,
          },
    situation: 'element',
    shortcuts: [],
    run: () => {
      accentSelected(accent);
    },
  });

const history =
  (action: Action, message: 'canvas.undo-done' | 'canvas.redo-done') =>
  (): void => {
    const before = modelStore.getState().present;
    stepHistory(() => {
      dispatch(action);
    });
    if (modelStore.getState().present !== before) {
      announce((t) => t(message));
    }
  };

/** Every command the studio offers, named once. */
export const commandTable = {
  open: fileCommand({
    id: 'open',
    label: 'commands.label-open',
    shortcuts: [mod('o')],
    operation: 'open',
  }),
  save: fileCommand({
    id: 'save',
    label: 'commands.label-save',
    shortcuts: [mod('s')],
    inTextFields: true,
    operation: 'save',
  }),
  'save-as': fileCommand({
    id: 'save-as',
    label: 'commands.label-save-as',
    shortcuts: [modShift('s')],
    inTextFields: true,
    operation: 'saveAs',
  }),
  convert: fileCommand({
    id: 'convert',
    label: 'commands.label-convert',
    shortcuts: [],
    available: convertible,
    operation: 'convert',
  }),
  'export-diagram': fileCommand({
    id: 'export-diagram',
    label: 'commands.label-export-diagram',
    shortcuts: [],
    operation: 'exportDiagram',
  }),
  'export-register': fileCommand({
    id: 'export-register',
    label: 'commands.label-export-register',
    shortcuts: [],
    operation: 'exportRegister',
  }),
  'export-markdown-complete': fileCommand({
    id: 'export-markdown-complete',
    label: 'commands.label-export-markdown-complete',
    shortcuts: [],
    operation: 'exportCompleteMarkdown',
  }),
  'export-typst': fileCommand({
    id: 'export-typst',
    label: 'commands.label-export-typst',
    shortcuts: [],
    operation: 'exportTypst',
  }),
  'export-pdf': fileCommand({
    id: 'export-pdf',
    label: 'commands.label-export-pdf',
    shortcuts: [],
    operation: 'exportPdf',
  }),
  'export-png': fileCommand({
    id: 'export-png',
    label: 'commands.label-export-png',
    shortcuts: [],
    operation: 'exportPng',
  }),
  'close-file': fileCommand({
    id: 'close-file',
    label: 'commands.label-close-file',
    shortcuts: [modShift('x')],
    operation: 'close',
  }),
  copy: editCommand({
    id: 'copy',
    label: 'commands.label-copy',
    shortcuts: [mod('c')],
    run: () => {
      void copySelected();
    },
  }),
  cut: editCommand({
    id: 'cut',
    label: 'commands.label-cut',
    shortcuts: [mod('x')],
    run: () => {
      void copySelected(true);
    },
  }),
  paste: editCommand({
    id: 'paste',
    label: 'commands.label-paste',
    situation: 'diagram',
    shortcuts: [mod('v')],
    run: (surface) => {
      void pasteSelected(() => surface.view.centre());
    },
  }),
  duplicate: editCommand({
    id: 'duplicate',
    label: 'commands.label-duplicate',
    shortcuts: [mod('d')],
    run: duplicateSelected,
  }),
  'edit-geometry': editCommand({
    id: 'edit-geometry',
    label: 'commands.label-edit-geometry',
    shortcuts: [shift('p')],
    run: () => {
      openSelectionControl('geometry');
    },
  }),
  'reconnect-source': editCommand({
    id: 'reconnect-source',
    label: 'commands.label-reconnect-source',
    situation: 'flow',
    shortcuts: [shift('s')],
    run: () => {
      openSelectionControl('source');
    },
  }),
  'reconnect-target': editCommand({
    id: 'reconnect-target',
    label: 'commands.label-reconnect-target',
    situation: 'flow',
    shortcuts: [shift('t')],
    run: () => {
      openSelectionControl('target');
    },
  }),
  'toggle-flow-direction': editCommand({
    id: 'toggle-flow-direction',
    label: 'commands.label-toggle-flow-direction',
    situation: 'flow',
    shortcuts: [shift('d')],
    run: toggleFlowDirection,
  }),
  'reverse-flow': editCommand({
    id: 'reverse-flow',
    label: 'commands.label-reverse-flow',
    situation: 'flow',
    shortcuts: [shift('r')],
    run: reverseSelectedFlow,
  }),
  'toggle-boundary-shape': editCommand({
    id: 'toggle-boundary-shape',
    label: 'commands.label-toggle-boundary-shape',
    shortcuts: [shift('b')],
    run: toggleBoundaryShape,
  }),
  'align-left': editCommand({
    id: 'align-left',
    label: 'commands.label-align-left',
    situation: 'several',
    shortcuts: [modShift('ArrowLeft')],
    run: () => {
      arrangeSelected('left');
    },
  }),
  'align-centre': editCommand({
    id: 'align-centre',
    label: 'commands.label-align-centre',
    situation: 'several',
    shortcuts: [modShift('h')],
    run: () => {
      arrangeSelected('centre');
    },
  }),
  'align-right': editCommand({
    id: 'align-right',
    label: 'commands.label-align-right',
    situation: 'several',
    shortcuts: [modShift('ArrowRight')],
    run: () => {
      arrangeSelected('right');
    },
  }),
  'align-top': editCommand({
    id: 'align-top',
    label: 'commands.label-align-top',
    situation: 'several',
    shortcuts: [modShift('ArrowUp')],
    run: () => {
      arrangeSelected('top');
    },
  }),
  'align-middle': editCommand({
    id: 'align-middle',
    label: 'commands.label-align-middle',
    situation: 'several',
    shortcuts: [modShift('v')],
    run: () => {
      arrangeSelected('middle');
    },
  }),
  'align-bottom': editCommand({
    id: 'align-bottom',
    label: 'commands.label-align-bottom',
    situation: 'several',
    shortcuts: [modShift('ArrowDown')],
    run: () => {
      arrangeSelected('bottom');
    },
  }),
  'distribute-horizontal': editCommand({
    id: 'distribute-horizontal',
    label: 'commands.label-distribute-horizontal',
    situation: 'several',
    shortcuts: [modShift('d')],
    run: () => {
      arrangeSelected('horizontal');
    },
  }),
  'distribute-vertical': editCommand({
    id: 'distribute-vertical',
    label: 'commands.label-distribute-vertical',
    situation: 'several',
    shortcuts: [modShift('b')],
    run: () => {
      arrangeSelected('vertical');
    },
  }),
  undo: command({
    id: 'undo',
    label: 'commands.label-undo',
    situation: 'anywhere',
    shortcuts: [mod('z')],
    inTextFields: true,
    run: history(Action.Undo(), 'canvas.undo-done'),
  }),
  redo: command({
    id: 'redo',
    label: 'commands.label-redo',
    situation: 'anywhere',
    shortcuts: [modShift('z'), mod('y', 'other')],
    inTextFields: true,
    run: history(Action.Redo(), 'canvas.redo-done'),
  }),
  delete: command({
    id: 'delete',
    label: 'commands.label-delete',
    situation: 'element',
    shortcuts: [bare('Delete'), bare('Backspace')],
    run: removeSelected,
  }),
  'delete-from-model': command({
    id: 'delete-from-model',
    label: 'commands.label-delete-from-model',
    situation: 'element',
    shortcuts: [shift('Delete'), shift('Backspace')],
    run: removeSelectedFromModel,
  }),
  'add-existing': command({
    id: 'add-existing',
    label: 'commands.label-add-existing',
    situation: 'diagram',
    shortcuts: [bare('e')],
    run: openAddExisting,
  }),
  'merge-into': command({
    id: 'merge-into',
    label: 'commands.label-merge-into',
    situation: 'element',
    shortcuts: [],
    available: mergeable,
    run: openMergeInto,
  }),
  rename: command({
    id: 'rename',
    label: 'commands.label-rename',
    situation: 'element',
    shortcuts: [bare('F2')],
    run: renameSelected,
  }),
  'model-panel': command({
    id: 'model-panel',
    label: 'commands.label-model-panel',
    situation: 'anywhere',
    shortcuts: [bare('m')],
    run: toggleModelPanel,
  }),
  'focus-threats': command({
    id: 'focus-threats',
    label: 'commands.label-focus-threats',
    situation: 'element',
    shortcuts: [bare('t')],
    run: focusThreatPanel,
  }),
  'select-all': command({
    id: 'select-all',
    label: 'commands.label-select-all',
    situation: 'diagram',
    shortcuts: [mod('a')],
    run: selectAll,
  }),
  'add-bend': command({
    id: 'add-bend',
    label: 'commands.label-add-bend',
    situation: 'flow',
    shortcuts: [character('+')],
    run: startBendInsertion,
  }),
  'start-flow': command({
    id: 'start-flow',
    label: 'commands.label-start-flow',
    situation: 'element',
    shortcuts: [bare('f')],
    run: startFlow,
  }),
  'snap-to-grid': command({
    id: 'snap-to-grid',
    label: 'commands.label-snap-to-grid',
    situation: 'diagram',
    shortcuts: [modShift('g')],
    run: toggleSnap,
  }),
  'threat-register': command({
    id: 'threat-register',
    label: 'commands.label-threat-register',
    situation: 'anywhere',
    shortcuts: [bare('r')],
    run: openThreatRegister,
  }),
  'reset-zoom': viewCommand({
    id: 'reset-zoom',
    label: 'commands.label-reset-zoom',
    shortcuts: [mod('1')],
    operation: 'resetZoom',
  }),
  'fit-selection': viewCommand({
    id: 'fit-selection',
    label: 'commands.label-fit-selection',
    situation: 'element',
    shortcuts: [shift('f')],
    operation: 'fitSelection',
  }),
  'fit-to-view': viewCommand({
    id: 'fit-to-view',
    label: 'commands.label-fit-to-view',
    shortcuts: [mod('0')],
    operation: 'fitToView',
  }),
  'zoom-in': viewCommand({
    id: 'zoom-in',
    label: 'commands.label-zoom-in',
    shortcuts: [mod('='), character('+', ['Mod'])],
    operation: 'zoomIn',
  }),
  'zoom-out': viewCommand({
    id: 'zoom-out',
    label: 'commands.label-zoom-out',
    shortcuts: [mod('-')],
    operation: 'zoomOut',
  }),
  'next-diagram': command({
    id: 'next-diagram',
    label: 'commands.label-next-diagram',
    situation: 'diagram',
    shortcuts: [bare('PageDown')],
    available: severalDiagrams,
    run: () => {
      stepDiagram('next');
    },
  }),
  'previous-diagram': command({
    id: 'previous-diagram',
    label: 'commands.label-previous-diagram',
    situation: 'diagram',
    shortcuts: [bare('PageUp')],
    available: severalDiagrams,
    run: () => {
      stepDiagram('previous');
    },
  }),
  'new-diagram': command({
    id: 'new-diagram',
    label: 'commands.label-new-diagram',
    situation: 'diagram',
    shortcuts: [],
    run: createDiagram,
  }),
  'rename-diagram': command({
    id: 'rename-diagram',
    label: 'commands.label-rename-diagram',
    situation: 'diagram',
    shortcuts: [],
    run: beginRenamingDiagram,
  }),
  'move-diagram-up': command({
    id: 'move-diagram-up',
    label: 'commands.label-move-diagram-up',
    situation: 'diagram',
    shortcuts: [],
    available: severalDiagrams,
    run: () => {
      moveActiveDiagram('start');
    },
  }),
  'move-diagram-down': command({
    id: 'move-diagram-down',
    label: 'commands.label-move-diagram-down',
    situation: 'diagram',
    shortcuts: [],
    available: severalDiagrams,
    run: () => {
      moveActiveDiagram('end');
    },
  }),
  'delete-diagram': command({
    id: 'delete-diagram',
    label: 'commands.label-delete-diagram',
    situation: 'diagram',
    shortcuts: [],
    available: severalDiagrams,
    run: deleteActiveDiagram,
  }),
  'select-tool': toolCommand({
    id: 'select-tool',
    label: 'commands.label-select-tool',
    shortcuts: [bare('v'), escapeChord, bare('1')],
    tool: 'select',
  }),
  'hand-tool': toolCommand({
    id: 'hand-tool',
    label: 'commands.label-hand-tool',
    shortcuts: [bare('h'), bare(' ')],
    tool: 'hand',
  }),
  'actor-tool': toolCommand({
    id: 'actor-tool',
    label: 'commands.label-actor-tool',
    shortcuts: [bare('a'), bare('2')],
    tool: 'actor',
  }),
  'process-tool': toolCommand({
    id: 'process-tool',
    label: 'commands.label-process-tool',
    shortcuts: [bare('p'), bare('3')],
    tool: 'process',
  }),
  'store-tool': toolCommand({
    id: 'store-tool',
    label: 'commands.label-store-tool',
    shortcuts: [bare('s'), bare('4')],
    tool: 'store',
  }),
  'note-tool': toolCommand({
    id: 'note-tool',
    label: 'commands.label-note-tool',
    shortcuts: [bare('n'), bare('7')],
    tool: 'note',
  }),
  'boundary-box-tool': toolCommand({
    id: 'boundary-box-tool',
    label: 'commands.label-boundary-box-tool',
    shortcuts: [bare('b'), bare('5')],
    tool: 'boundary-box',
  }),
  'boundary-curve-tool': toolCommand({
    id: 'boundary-curve-tool',
    label: 'commands.label-boundary-curve-tool',
    shortcuts: [bare('c'), bare('6')],
    tool: 'boundary-curve',
  }),
  'accent-none': accentCommand({ id: 'accent-none', accent: undefined }),
  'accent-s1': accentCommand({ id: 'accent-s1', accent: 's1' }),
  'accent-s2': accentCommand({ id: 'accent-s2', accent: 's2' }),
  'accent-s3': accentCommand({ id: 'accent-s3', accent: 's3' }),
  'accent-s4': accentCommand({ id: 'accent-s4', accent: 's4' }),
  'accent-l1': accentCommand({ id: 'accent-l1', accent: 'l1' }),
  'accent-l2': accentCommand({ id: 'accent-l2', accent: 'l2' }),
  'accent-l3': accentCommand({ id: 'accent-l3', accent: 'l3' }),
  'accent-l4': accentCommand({ id: 'accent-l4', accent: 'l4' }),
  'shortcut-reference': command({
    id: 'shortcut-reference',
    label: 'commands.label-shortcut-reference',
    situation: 'anywhere',
    shortcuts: [character('?'), bare('F1')],
    run: (surface) => {
      surface.reference.toggle();
    },
  }),
} as const satisfies Record<string, CommandEntry>;
