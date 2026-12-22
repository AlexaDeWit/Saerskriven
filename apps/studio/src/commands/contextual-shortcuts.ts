import {
  keyboardResizeStep,
  resizeKeys,
  shiftedKeyboardResizeStep,
} from '@saerskriven/canvas';
import type { StudioTranslator } from '../messages/catalogues.js';
import {
  bare,
  describeShortcutEntries,
  enterChord,
  escapeChord,
  firedBy,
  mod,
  shift,
  type ChordEvent,
  type Platform,
  type ShortcutEntry,
} from './shortcuts.js';
import type { Situation } from './situations.js';

type ContextualShortcutEntry = ShortcutEntry & {
  readonly situation: Situation;
};

const arrowKeys = resizeKeys.map(bare);
const shiftedArrowKeys = resizeKeys.map(shift);
const enterKey = [enterChord];
const escapeKey = [escapeChord];

const table = {
  'choose-bend-segment': {
    id: 'choose-bend-segment',
    label: 'commands.key-choose-bend-segment',
    situation: 'drawing',
    shortcuts: [bare('ArrowLeft'), bare('ArrowRight')],
    when: 'commands.key-when-choosing-segment',
  },
  'commit-bend': {
    id: 'commit-bend',
    label: 'commands.key-commit-bend',
    situation: 'drawing',
    shortcuts: enterKey,
    when: 'commands.key-when-segment-or-position',
  },
  'cancel-bend': {
    id: 'cancel-bend',
    label: 'commands.key-cancel-bend',
    situation: 'drawing',
    shortcuts: escapeKey,
    when: 'commands.key-when-bend-gesture',
  },
  'move-bend': {
    id: 'move-bend',
    label: { id: 'commands.key-move-bend', units: keyboardResizeStep },
    situation: 'drawing',
    shortcuts: arrowKeys,
    when: 'commands.key-when-bend-handle-or-position',
  },
  'move-bend-far': {
    id: 'move-bend-far',
    label: { id: 'commands.key-move-bend', units: shiftedKeyboardResizeStep },
    situation: 'drawing',
    shortcuts: shiftedArrowKeys,
    when: 'commands.key-when-bend-handle-or-position',
  },
  'remove-bend': {
    id: 'remove-bend',
    label: 'commands.key-remove-bend',
    situation: 'drawing',
    shortcuts: [bare('Delete'), bare('Backspace')],
    when: 'commands.key-when-existing-bend-handle',
  },
  'pin-flow-end': {
    id: 'pin-flow-end',
    label: 'commands.key-pin-flow-end',
    situation: 'drawing',
    shortcuts: arrowKeys,
    when: 'commands.key-when-flow-end-handle',
  },
  'release-flow-end': {
    id: 'release-flow-end',
    label: 'commands.key-release-flow-end',
    situation: 'drawing',
    shortcuts: [bare('Delete'), bare('Backspace')],
    when: 'commands.key-when-flow-end-handle',
  },
  'move-free-end': {
    id: 'move-free-end',
    label: { id: 'commands.key-move-free-end', units: keyboardResizeStep },
    situation: 'drawing',
    shortcuts: arrowKeys,
    when: 'commands.key-when-free-end-handle',
  },
  'move-free-end-far': {
    id: 'move-free-end-far',
    label: {
      id: 'commands.key-move-free-end',
      units: shiftedKeyboardResizeStep,
    },
    situation: 'drawing',
    shortcuts: shiftedArrowKeys,
    when: 'commands.key-when-free-end-handle',
  },
  'keep-free-end': {
    id: 'keep-free-end',
    label: 'commands.key-keep-free-end',
    situation: 'drawing',
    shortcuts: [bare('Delete'), bare('Backspace')],
    when: 'commands.key-when-free-end-handle',
  },
  'focus-canvas-item': {
    id: 'focus-canvas-item',
    label: 'commands.key-focus-canvas-item',
    situation: 'diagram',
    shortcuts: [bare('Tab'), shift('Tab')],
    when: 'commands.key-when-canvas-focus',
  },
  'select-canvas-item': {
    id: 'select-canvas-item',
    label: 'commands.key-select-canvas-item',
    situation: 'diagram',
    shortcuts: [enterChord, bare(' ')],
    when: 'commands.key-when-not-only-selected',
  },
  'edit-canvas-text': {
    id: 'edit-canvas-text',
    label: 'commands.key-edit-canvas-text',
    situation: 'element',
    shortcuts: enterKey,
    when: 'commands.key-when-only-selected',
  },
  'open-element-menu': {
    id: 'open-element-menu',
    label: 'commands.key-open-element-menu',
    situation: 'element',
    shortcuts: [shift('F10')],
    when: 'commands.key-when-canvas-item-focus',
  },
  'toggle-canvas-item': {
    id: 'toggle-canvas-item',
    label: 'commands.key-toggle-canvas-item',
    situation: 'diagram',
    shortcuts: [shift('Enter')],
    when: 'commands.key-when-canvas-item-focus',
  },
  'move-selection': {
    id: 'move-selection',
    label: { id: 'commands.key-move-selection', units: keyboardResizeStep },
    situation: 'element',
    shortcuts: arrowKeys,
    when: 'commands.key-when-selected-item-focus',
  },
  'move-selection-far': {
    id: 'move-selection-far',
    label: {
      id: 'commands.key-move-selection',
      units: shiftedKeyboardResizeStep,
    },
    situation: 'element',
    shortcuts: shiftedArrowKeys,
    when: 'commands.key-when-selected-item-focus',
  },
  'resize-selection': {
    id: 'resize-selection',
    label: { id: 'commands.key-resize-selection', units: keyboardResizeStep },
    situation: 'drawing',
    shortcuts: arrowKeys,
    when: 'commands.key-when-resize-control-focus',
  },
  'resize-selection-far': {
    id: 'resize-selection-far',
    label: {
      id: 'commands.key-resize-selection',
      units: shiftedKeyboardResizeStep,
    },
    situation: 'drawing',
    shortcuts: shiftedArrowKeys,
    when: 'commands.key-when-resize-control-focus',
  },
  'move-curve-point': {
    id: 'move-curve-point',
    label: { id: 'commands.key-move-curve-point', units: keyboardResizeStep },
    situation: 'drawing',
    shortcuts: arrowKeys,
    when: 'commands.key-when-curve-point-handle',
  },
  'move-curve-point-far': {
    id: 'move-curve-point-far',
    label: {
      id: 'commands.key-move-curve-point',
      units: shiftedKeyboardResizeStep,
    },
    situation: 'drawing',
    shortcuts: shiftedArrowKeys,
    when: 'commands.key-when-curve-point-handle',
  },
  'remove-curve-point': {
    id: 'remove-curve-point',
    label: 'commands.key-remove-curve-point',
    situation: 'drawing',
    shortcuts: [bare('Delete'), bare('Backspace')],
    when: 'commands.key-when-curve-point-handle',
  },
  'cancel-curve-point': {
    id: 'cancel-curve-point',
    label: 'commands.key-cancel-curve-point',
    situation: 'drawing',
    shortcuts: escapeKey,
    when: 'commands.key-when-curve-point-gesture',
  },
  'place-at-centre': {
    id: 'place-at-centre',
    label: 'commands.key-place-at-centre',
    situation: 'drawing',
    shortcuts: enterKey,
    when: 'commands.key-when-item-tool-active',
  },
  'finish-boundary-curve': {
    id: 'finish-boundary-curve',
    label: 'commands.key-finish-boundary-curve',
    situation: 'drawing',
    shortcuts: enterKey,
    when: 'commands.key-when-two-waypoints',
  },
  'move-through-flow-targets': {
    id: 'move-through-flow-targets',
    label: 'commands.key-move-through-flow-targets',
    situation: 'drawing',
    shortcuts: [bare('ArrowUp'), bare('ArrowDown')],
    when: 'commands.key-when-destination-list-open',
  },
  'choose-flow-target': {
    id: 'choose-flow-target',
    label: 'commands.key-choose-flow-target',
    situation: 'drawing',
    shortcuts: enterKey,
    when: 'commands.key-when-destination-focus',
  },
  'cancel-flow-target': {
    id: 'cancel-flow-target',
    label: 'commands.key-cancel-flow-target',
    situation: 'drawing',
    shortcuts: escapeKey,
    when: 'commands.key-when-destination-list-open',
  },
  'commit-name': {
    id: 'commit-name',
    label: 'commands.key-commit-name',
    situation: 'typing',
    shortcuts: enterKey,
    when: 'commands.key-when-single-line-editor',
  },
  'commit-note': {
    id: 'commit-note',
    label: 'commands.key-commit-note',
    situation: 'typing',
    shortcuts: [mod('Enter')],
    when: 'commands.key-when-note-editor',
  },
  'cancel-canvas-text': {
    id: 'cancel-canvas-text',
    label: 'commands.key-cancel-canvas-text',
    situation: 'typing',
    shortcuts: escapeKey,
    when: 'commands.key-when-canvas-text-editor',
  },
  'close-threat-panel': {
    id: 'close-threat-panel',
    label: 'commands.key-close-threat-panel',
    situation: 'lists',
    shortcuts: escapeKey,
    when: 'commands.key-when-inside-threat-panel',
  },
  'close-model-panel': {
    id: 'close-model-panel',
    label: 'commands.key-close-model-panel',
    situation: 'lists',
    shortcuts: escapeKey,
    when: 'commands.key-when-inside-model-panel',
  },
  'close-threat-register': {
    id: 'close-threat-register',
    label: 'commands.key-close-threat-register',
    situation: 'lists',
    shortcuts: escapeKey,
    when: 'commands.key-when-inside-register',
  },
  'close-add-existing': {
    id: 'close-add-existing',
    label: 'commands.key-close-add-existing',
    situation: 'lists',
    shortcuts: escapeKey,
    when: 'commands.key-when-inside-add-existing',
  },
  'close-shortcut-reference': {
    id: 'close-shortcut-reference',
    label: 'commands.key-close-shortcut-reference',
    situation: 'lists',
    shortcuts: escapeKey,
    when: 'commands.key-when-inside-reference',
  },
  'move-in-list': {
    id: 'move-in-list',
    label: 'commands.key-move-in-list',
    situation: 'lists',
    shortcuts: [bare('ArrowUp'), bare('ArrowDown')],
    when: 'commands.key-when-inside-list',
  },
  'list-ends': {
    id: 'list-ends',
    label: 'commands.key-list-ends',
    situation: 'lists',
    shortcuts: [bare('Home'), bare('End')],
    when: 'commands.key-when-inside-list',
  },
  'move-in-toolbar': {
    id: 'move-in-toolbar',
    label: 'commands.key-move-in-toolbar',
    situation: 'lists',
    shortcuts: [bare('ArrowLeft'), bare('ArrowRight')],
    when: 'commands.key-when-inside-toolbar',
  },
  'toolbar-ends': {
    id: 'toolbar-ends',
    label: 'commands.key-toolbar-ends',
    situation: 'lists',
    shortcuts: [bare('Home'), bare('End')],
    when: 'commands.key-when-inside-toolbar',
  },
} as const satisfies Record<string, ContextualShortcutEntry>;

/** The known identifier of one contextual shortcut. */
export type ContextualShortcutId = keyof typeof table;

/** Every contextual shortcut, in declaration order. */
export const contextualShortcuts: readonly (ContextualShortcutEntry & {
  readonly id: ContextualShortcutId;
})[] = Object.values(table);

/** Whether `event` presses the contextual shortcut named by `id`. */
export function pressesContextualShortcut(
  id: ContextualShortcutId,
  event: ChordEvent,
  platform: Platform,
): boolean {
  return table[id].shortcuts.some((chord) => firedBy(event, chord, platform));
}

/** The spoken description of the selected contextual shortcuts. */
export function describeContextualShortcuts(
  ids: readonly ContextualShortcutId[],
  platform: Platform,
  t: StudioTranslator['t'],
): string {
  return describeShortcutEntries(
    ids.map((id) => table[id]),
    platform,
    t,
  );
}
