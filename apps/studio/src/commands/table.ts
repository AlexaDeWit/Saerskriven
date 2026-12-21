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
export type CommandEntry = ShortcutEntry & {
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
): Built<Id> =>
  command({
    situation: 'element',
    ...entry,
    when: 'commands.when-selection-outside-fields-and-overlays',
  });

const fileCommand = <const Id extends string>({
  operation,
  ...entry
}: Pick<Built<Id>, 'id' | 'label' | 'shortcuts' | 'when' | 'available'> & {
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
}: Pick<Built<Id>, 'id' | 'label' | 'shortcuts' | 'when'> & {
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
}: Pick<Built<Id>, 'id' | 'label' | 'shortcuts' | 'when'> & {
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
    when: 'commands.when-accent-bar',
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
    when: 'commands.when-outside-text-fields',
    operation: 'open',
  }),
  save: fileCommand({
    id: 'save',
    label: 'commands.label-save',
    shortcuts: [mod('s')],
    when: 'commands.when-anywhere',
    inTextFields: true,
    operation: 'save',
  }),
  'save-as': fileCommand({
    id: 'save-as',
    label: 'commands.label-save-as',
    shortcuts: [modShift('s')],
    when: 'commands.when-anywhere',
    inTextFields: true,
    operation: 'saveAs',
  }),
  convert: fileCommand({
    id: 'convert',
    label: 'commands.label-convert',
    shortcuts: [],
    when: 'commands.when-menu',
    available: convertible,
    operation: 'convert',
  }),
  'export-diagram': fileCommand({
    id: 'export-diagram',
    label: 'commands.label-export-diagram',
    shortcuts: [],
    when: 'commands.when-menu',
    operation: 'exportDiagram',
  }),
  'export-register': fileCommand({
    id: 'export-register',
    label: 'commands.label-export-register',
    shortcuts: [],
    when: 'commands.when-menu',
    operation: 'exportRegister',
  }),
  'export-markdown-complete': fileCommand({
    id: 'export-markdown-complete',
    label: 'commands.label-export-markdown-complete',
    shortcuts: [],
    when: 'commands.when-menu',
    operation: 'exportCompleteMarkdown',
  }),
  'export-typst': fileCommand({
    id: 'export-typst',
    label: 'commands.label-export-typst',
    shortcuts: [],
    when: 'commands.when-menu',
    operation: 'exportTypst',
  }),
  'export-pdf': fileCommand({
    id: 'export-pdf',
    label: 'commands.label-export-pdf',
    shortcuts: [],
    when: 'commands.when-menu',
    operation: 'exportPdf',
  }),
  'export-png': fileCommand({
    id: 'export-png',
    label: 'commands.label-export-png',
    shortcuts: [],
    when: 'commands.when-menu',
    operation: 'exportPng',
  }),
  'close-file': fileCommand({
    id: 'close-file',
    label: 'commands.label-close-file',
    shortcuts: [modShift('x')],
    when: 'commands.when-outside-text-fields',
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
    when: 'commands.when-anywhere',
    inTextFields: true,
    run: history(Action.Undo(), 'canvas.undo-done'),
  }),
  redo: command({
    id: 'redo',
    label: 'commands.label-redo',
    situation: 'anywhere',
    shortcuts: [modShift('z'), mod('y', 'other')],
    when: 'commands.when-anywhere',
    inTextFields: true,
    run: history(Action.Redo(), 'canvas.redo-done'),
  }),
  delete: command({
    id: 'delete',
    label: 'commands.label-delete',
    situation: 'element',
    shortcuts: [bare('Delete'), bare('Backspace')],
    when: 'commands.when-selection-exists-outside-fields',
    run: removeSelected,
  }),
  'delete-from-model': command({
    id: 'delete-from-model',
    label: 'commands.label-delete-from-model',
    situation: 'element',
    shortcuts: [shift('Delete'), shift('Backspace')],
    when: 'commands.when-selection-exists-outside-fields',
    run: removeSelectedFromModel,
  }),
  'add-existing': command({
    id: 'add-existing',
    label: 'commands.label-add-existing',
    situation: 'diagram',
    shortcuts: [bare('e')],
    when: 'commands.when-outside-fields-and-menus',
    run: openAddExisting,
  }),
  'merge-into': command({
    id: 'merge-into',
    label: 'commands.label-merge-into',
    situation: 'element',
    shortcuts: [],
    when: 'commands.when-merge-into',
    available: mergeable,
    run: openMergeInto,
  }),
  rename: command({
    id: 'rename',
    label: 'commands.label-rename',
    situation: 'element',
    shortcuts: [bare('F2')],
    when: 'commands.when-one-renameable-item',
    run: renameSelected,
  }),
  'model-panel': command({
    id: 'model-panel',
    label: 'commands.label-model-panel',
    situation: 'anywhere',
    shortcuts: [bare('m')],
    when: 'commands.when-model-panel',
    run: toggleModelPanel,
  }),
  'focus-threats': command({
    id: 'focus-threats',
    label: 'commands.label-focus-threats',
    situation: 'element',
    shortcuts: [bare('t')],
    when: 'commands.when-one-item-outside-fields',
    run: focusThreatPanel,
  }),
  'select-all': command({
    id: 'select-all',
    label: 'commands.label-select-all',
    situation: 'diagram',
    shortcuts: [mod('a')],
    when: 'commands.when-outside-fields',
    run: selectAll,
  }),
  'add-bend': command({
    id: 'add-bend',
    label: 'commands.label-add-bend',
    situation: 'flow',
    shortcuts: [character('+')],
    when: 'commands.when-one-flow-selected',
    run: startBendInsertion,
  }),
  'start-flow': command({
    id: 'start-flow',
    label: 'commands.label-start-flow',
    situation: 'element',
    shortcuts: [bare('f')],
    when: 'commands.when-one-item-selected',
    run: startFlow,
  }),
  'snap-to-grid': command({
    id: 'snap-to-grid',
    label: 'commands.label-snap-to-grid',
    situation: 'diagram',
    shortcuts: [modShift('g')],
    when: 'commands.when-menu',
    run: toggleSnap,
  }),
  'threat-register': command({
    id: 'threat-register',
    label: 'commands.label-threat-register',
    situation: 'anywhere',
    shortcuts: [bare('r')],
    when: 'commands.when-threat-register',
    run: openThreatRegister,
  }),
  'reset-zoom': viewCommand({
    id: 'reset-zoom',
    label: 'commands.label-reset-zoom',
    shortcuts: [mod('1')],
    when: 'commands.when-outside-text-fields',
    operation: 'resetZoom',
  }),
  'fit-selection': viewCommand({
    id: 'fit-selection',
    label: 'commands.label-fit-selection',
    situation: 'element',
    shortcuts: [shift('f')],
    when: 'commands.when-selection-outside-fields',
    operation: 'fitSelection',
  }),
  'fit-to-view': viewCommand({
    id: 'fit-to-view',
    label: 'commands.label-fit-to-view',
    shortcuts: [mod('0')],
    when: 'commands.when-outside-fields',
    operation: 'fitToView',
  }),
  'zoom-in': viewCommand({
    id: 'zoom-in',
    label: 'commands.label-zoom-in',
    shortcuts: [mod('='), character('+', ['Mod'])],
    when: 'commands.when-outside-fields',
    operation: 'zoomIn',
  }),
  'zoom-out': viewCommand({
    id: 'zoom-out',
    label: 'commands.label-zoom-out',
    shortcuts: [mod('-')],
    when: 'commands.when-outside-fields',
    operation: 'zoomOut',
  }),
  'next-diagram': command({
    id: 'next-diagram',
    label: 'commands.label-next-diagram',
    situation: 'diagram',
    shortcuts: [bare('PageDown')],
    when: 'commands.when-several-diagrams',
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
    when: 'commands.when-several-diagrams',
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
    when: 'commands.when-diagram-switcher',
    run: createDiagram,
  }),
  'rename-diagram': command({
    id: 'rename-diagram',
    label: 'commands.label-rename-diagram',
    situation: 'diagram',
    shortcuts: [],
    when: 'commands.when-diagram-switcher-with-diagram',
    run: beginRenamingDiagram,
  }),
  'select-tool': toolCommand({
    id: 'select-tool',
    label: 'commands.label-select-tool',
    shortcuts: [bare('v'), escapeChord, bare('1')],
    when: 'commands.when-select-tool',
    tool: 'select',
  }),
  'hand-tool': toolCommand({
    id: 'hand-tool',
    label: 'commands.label-hand-tool',
    shortcuts: [bare('h'), bare(' ')],
    when: 'commands.when-hand-tool',
    tool: 'hand',
  }),
  'actor-tool': toolCommand({
    id: 'actor-tool',
    label: 'commands.label-actor-tool',
    shortcuts: [bare('a'), bare('2')],
    when: 'commands.when-outside-fields-and-menus',
    tool: 'actor',
  }),
  'process-tool': toolCommand({
    id: 'process-tool',
    label: 'commands.label-process-tool',
    shortcuts: [bare('p'), bare('3')],
    when: 'commands.when-outside-fields-and-menus',
    tool: 'process',
  }),
  'store-tool': toolCommand({
    id: 'store-tool',
    label: 'commands.label-store-tool',
    shortcuts: [bare('s'), bare('4')],
    when: 'commands.when-outside-fields-and-menus',
    tool: 'store',
  }),
  'note-tool': toolCommand({
    id: 'note-tool',
    label: 'commands.label-note-tool',
    shortcuts: [bare('n'), bare('7')],
    when: 'commands.when-outside-fields-and-menus',
    tool: 'note',
  }),
  'boundary-box-tool': toolCommand({
    id: 'boundary-box-tool',
    label: 'commands.label-boundary-box-tool',
    shortcuts: [bare('b'), bare('5')],
    when: 'commands.when-outside-fields-and-menus',
    tool: 'boundary-box',
  }),
  'boundary-curve-tool': toolCommand({
    id: 'boundary-curve-tool',
    label: 'commands.label-boundary-curve-tool',
    shortcuts: [bare('c'), bare('6')],
    when: 'commands.when-outside-fields-and-menus',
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
    when: 'commands.when-outside-fields-and-menus',
    run: (surface) => {
      surface.reference.toggle();
    },
  }),
} as const satisfies Record<string, CommandEntry>;
