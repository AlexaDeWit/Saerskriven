import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { holdHandTool, releaseHandTool } from '../canvas/tools.js';
import {
  pressesContextualShortcut,
  type ContextualShortcutId,
} from './contextual-shortcuts.js';
import { commandFor, runCommand, type Command } from './registry.js';
import type { CommandSurface } from './surface.js';
import { modelStore } from '../store/store.js';
import { forgetTyping, noteTyping, typedIn } from '../ui/typed-text.js';
import { hostPlatform, type ChordEvent, type Platform } from './shortcuts.js';

const nothing = (): void => undefined;

/** Commands without a mounted surface do nothing. Store commands remain available. */
export const unmountedSurface: CommandSurface = {
  files: {
    open: nothing,
    save: nothing,
    saveAs: nothing,
    convert: nothing,
    exportDiagram: nothing,
    exportRegister: nothing,
    exportCompleteMarkdown: nothing,
    exportTypst: nothing,
    exportPdf: nothing,
    exportPng: nothing,
    close: nothing,
  },
  reference: { toggle: nothing },
  view: {
    centre: () => ({ x: 0, y: 0 }),
    zoomIn: nothing,
    zoomOut: nothing,
    fitToView: nothing,
    fitSelection: nothing,
    resetZoom: nothing,
  },
};

type KeyboardOwner = 'page' | 'typing' | 'overlay';

const overlaySelector =
  '[role="combobox"][aria-expanded="true"], [role="listbox"], [role="menu"], [role="dialog"]';

const typingSelector =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="combobox"], [data-choice-field], [data-add-existing], [data-own-keys]';

const typedText = 'textarea, input:not([type="radio"], [type="checkbox"])';

const nativeActivationSelector = 'button, a[href]';

/** Whether Enter or Space should activate the focused native control. */
export function nativeActivationTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(nativeActivationSelector) !== null
  );
}

/**
 * Who holds the keyboard while `target` has focus. A listbox trigger counts
 * as an overlay only while `aria-expanded` says it is open, and as typing
 * while closed, as the button of a filtered list does, whose typing opens the
 * list. The picker under the card counts as typing, so a page key
 * such as Delete does not act on the selection behind it. So does everything in
 * a field a pane opens in place, marked `data-own-keys`.
 */
export function keyboardOwner(target: EventTarget | null): KeyboardOwner {
  if (!(target instanceof Element)) {
    return 'page';
  }
  if (target.closest(overlaySelector) !== null) {
    return 'overlay';
  }
  return target.closest(typingSelector) === null ? 'page' : 'typing';
}

/**
 * The key handler of a pane that closes on the contextual shortcut
 * `shortcut`: it claims the press and runs `close`, unless an open overlay
 * inside the pane, or a field opened in place that closes on the same press
 * (`data-own-keys`), is handling it.
 */
export function closingOn(
  shortcut: ContextualShortcutId,
  close: () => void,
): (
  event: ChordEvent & Pick<KeyboardEvent, 'target' | 'preventDefault'>,
) => void {
  return (event) => {
    if (
      !pressesContextualShortcut(shortcut, event, hostPlatform) ||
      keyboardOwner(event.target) === 'overlay' ||
      (event.target instanceof Element &&
        event.target.closest('[data-own-keys]') !== null)
    ) {
      return;
    }
    event.preventDefault();
    close();
  };
}

/**
 * Selects a command while respecting handled events, overlays, and text-field
 * ownership. A field typed in since focus came to it keeps the presses of a
 * command that is there `until-typed`, so undo takes back the typing.
 */
export function commandForKey(
  event: KeyboardEvent,
  platform: Platform,
): Command | undefined {
  const owner = keyboardOwner(event.target);
  if (event.defaultPrevented || owner === 'overlay') {
    return undefined;
  }
  const command = commandFor(event, platform);
  if (
    command === undefined ||
    (owner === 'typing' && !actsWhileTyping(command, event.target)) ||
    command.available?.(modelStore.getState()) === false
  ) {
    return undefined;
  }
  return command;
}

function actsWhileTyping(
  { inTextFields }: Command,
  field: EventTarget | null,
): boolean {
  return inTextFields === 'until-typed' ? !typedIn(field) : inTextFields;
}

function takesPageText(command: Command, target: EventTarget | null): boolean {
  const text = document.getSelection();
  return (
    (command.id === 'copy' || command.id === 'cut') &&
    text !== null &&
    !text.isCollapsed &&
    text.toString() !== '' &&
    !(target instanceof Element && target.closest('.react-flow') !== null)
  );
}

/**
 * Binds registered chords at page scope and suppresses matching browser
 * shortcuts. Copy and Cut are the browser's own while text of the page is
 * selected and focus is outside the canvas.
 */
export function useCommandKeys(surface: CommandSurface): void {
  useEffect(() => {
    const pressed = (event: KeyboardEvent): void => {
      if (event.key === ' ' && nativeActivationTarget(event.target)) {
        return;
      }
      const command = commandForKey(event, hostPlatform);
      if (command === undefined || takesPageText(command, event.target)) {
        return;
      }
      event.preventDefault();
      if (command.id === 'hand-tool' && event.key === ' ') {
        holdHandTool();
      } else {
        runCommand(command, surface);
      }
    };
    const released = (event: KeyboardEvent): void => {
      if (event.key === ' ') {
        releaseHandTool();
      }
    };
    const wrote = (event: Event): void => {
      if (event.target instanceof Element && event.target.matches(typedText)) {
        noteTyping(event.target);
      }
    };
    document.addEventListener('input', wrote);
    document.addEventListener('focusout', forgetTyping);
    document.addEventListener('keydown', pressed);
    document.addEventListener('keyup', released);
    window.addEventListener('blur', releaseHandTool);
    return () => {
      document.removeEventListener('input', wrote);
      document.removeEventListener('focusout', forgetTyping);
      document.removeEventListener('keydown', pressed);
      document.removeEventListener('keyup', released);
      window.removeEventListener('blur', releaseHandTool);
    };
  }, [surface]);
}

const surfaceContext = createContext<CommandSurface>(unmountedSurface);

type CommandSurfaceProviderProps = {
  readonly surface: CommandSurface;
  readonly children: ReactNode;
};

/** Shares one command surface between keyboard dispatch and controls. */
export function CommandSurfaceProvider({
  surface,
  children,
}: CommandSurfaceProviderProps) {
  useCommandKeys(surface);
  return (
    <surfaceContext.Provider value={surface}>
      {children}
    </surfaceContext.Provider>
  );
}

/** The surface a control runs its command against. */
export function useCommandSurface(): CommandSurface {
  return useContext(surfaceContext);
}
