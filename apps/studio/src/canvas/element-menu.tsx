import { elementsById, type ElementId } from '@saerskriven/model';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
} from 'react';
import { pressesContextualShortcut } from '../commands/contextual-shortcuts.js';
import { hostPlatform } from '../commands/shortcuts.js';
import { ActionsMenuAt, MenuRule } from '../files/actions-menu.js';
import { MenuCommand } from '../files/menu-items.js';
import { useTranslator } from '../messages/locale.js';
import { ElementActions } from '../panel/element-actions.js';
import { elementHeading } from '../panel/threats.js';
import { Action } from '../store/actions.js';
import { elementById, selectedElement } from '../store/selectors.js';
import { dispatch, modelStore, useModelStore } from '../store/store.js';
import {
  drawnElement,
  focusElement,
  focusFirstSelectedOrCanvas,
} from './edits.js';
import { pointerDistance } from './elements.js';
import { SelectionActions } from './selection-toolbar.js';
import { currentTool } from './tools.js';

const longPress = 500;

const longPressReach = 10;

type MenuPlace = {
  readonly element: ElementId;
  readonly x: number;
  readonly y: number;
};

type Press = {
  readonly timer: number;
  readonly start: { readonly x: number; readonly y: number };
};

const midDrag = ({ buttons, ctrlKey }: MouseEvent<HTMLElement>): boolean =>
  buttons % 2 === 1 && !ctrlKey;

const ownGesture = '.react-flow__resize-control, .react-flow__handle';

/**
 * What opens the menu of a drawn element where it is: a right click, a long
 * press, which iOS gives no event of its own, or Shift+F10 on the one with
 * focus. An element that is not selected is selected alone first, and one of
 * several selected keeps them all. It opens in the select tool alone, and
 * `settle` puts back a gesture the press may have begun. The finger that
 * opened it does nothing more until it lifts. It stays shut for a second button
 * pressed during a drag, and for a finger held on a resize or connection
 * handle, whose gesture is its own. A field keeps the browser's own menu.
 */
export function useElementMenu(
  elements: ReadonlyMap<string, ElementId>,
  settle: () => void,
) {
  const [place, setPlace] = useState<MenuPlace | undefined>(undefined);
  const press = useRef<Press | undefined>(undefined);
  const held = useRef(false);
  const gripped = useRef(false);

  const release = useCallback((): void => {
    window.clearTimeout(press.current?.timer);
    press.current = undefined;
    gripped.current = false;
  }, []);
  useEffect(() => release, [release]);

  const openAt = (next: MenuPlace): boolean => {
    const { selection, inlineEditor } = modelStore.getState();
    if (currentTool().active !== 'select' || inlineEditor !== undefined) {
      return false;
    }
    release();
    settle();
    if (!selection.includes(next.element)) {
      dispatch(Action.Select({ elementIds: [next.element] }));
    }
    setPlace(next);
    return true;
  };

  return {
    place,
    close: useCallback((): void => {
      setPlace(undefined);
    }, []),
    release,
    contextMenu: (event: MouseEvent<HTMLElement>): void => {
      if (place !== undefined || gripped.current) {
        event.preventDefault();
        return;
      }
      const element = drawnElement(event.target, elements);
      const touched = press.current !== undefined;
      if (
        element !== undefined &&
        (touched || !midDrag(event)) &&
        openAt({ element, x: event.clientX, y: event.clientY })
      ) {
        held.current = touched;
        event.preventDefault();
      }
    },
    pointerDown: (event: PointerEvent<HTMLElement>): void => {
      release();
      if (!event.isPrimary) {
        return;
      }
      held.current = false;
      const element = drawnElement(event.target, elements);
      if (element === undefined || event.pointerType !== 'touch') {
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest(ownGesture) !== null
      ) {
        gripped.current = true;
        return;
      }
      const start = { x: event.clientX, y: event.clientY };
      press.current = {
        start,
        timer: window.setTimeout(() => {
          held.current = openAt({ element, ...start });
        }, longPress),
      };
    },
    pointerMove: (event: PointerEvent<HTMLElement>): void => {
      if (
        press.current !== undefined &&
        pointerDistance(event, press.current.start) > longPressReach
      ) {
        release();
      }
    },
    touchMove: (event: TouchEvent<HTMLElement>): void => {
      if (held.current) {
        event.stopPropagation();
      }
    },
    touchEnd: (event: TouchEvent<HTMLElement>): void => {
      if (held.current) {
        held.current = false;
        event.preventDefault();
      }
    },
    keyDown: (event: KeyboardEvent<HTMLElement>): boolean => {
      const element = drawnElement(event.target, elements);
      if (
        element === undefined ||
        !(event.target instanceof Element) ||
        !pressesContextualShortcut('open-element-menu', event, hostPlatform)
      ) {
        return false;
      }
      const box = event.target.getBoundingClientRect();
      const opened = openAt({
        element,
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
      });
      if (opened) {
        event.preventDefault();
        event.stopPropagation();
      }
      return opened;
    },
  };
}

/**
 * The menu {@link useElementMenu} opened: what the menu beside the name in the
 * element's panel holds, or for several selected, what the menu of their
 * toolbar does. Closing it hands focus back to the element, or to its copy
 * where Duplicate made one.
 */
export function ElementMenu({
  place,
  onClose,
}: {
  readonly place: MenuPlace | undefined;
  readonly onClose: () => void;
}) {
  const element = useModelStore((state) => {
    const id = selectedElement(state);
    return id === undefined ? undefined : elementById(state, id);
  });
  const facts = useModelStore((state) => state.present.elements);
  const nothing = useModelStore((state) => state.selection.length === 0);
  const { t } = useTranslator();
  const on = place?.element;
  const goBack = useCallback((): void => {
    if (on !== undefined && modelStore.getState().selection.includes(on)) {
      focusElement(on);
    } else {
      focusFirstSelectedOrCanvas();
    }
  }, [on]);
  if (place === undefined || nothing) {
    return null;
  }

  return (
    <ActionsMenuAt
      at={place}
      label={
        element === undefined
          ? t('menu.selection-actions')
          : t('panel.actions-for', {
              name: elementHeading(element, elementsById(facts), t),
            })
      }
      onClose={onClose}
      onReturn={goBack}
    >
      {element === undefined ? (
        <SelectionActions />
      ) : (
        <>
          <ElementActions element={element} />
          <MenuRule />
          <MenuCommand command="delete-from-model" />
        </>
      )}
    </ActionsMenuAt>
  );
}
