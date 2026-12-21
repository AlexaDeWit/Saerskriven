import type { ElementId } from '@saerskriven/model';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../app/app.js';
import { appTimeout } from '../app/app.fixtures.js';
import { resetTools } from '../canvas/tools.js';
import { canvasModel, requestFlow } from '../canvas/canvas.fixtures.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import { actorElement, processElement } from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { contextualShortcuts } from './contextual-shortcuts.js';
import { commands } from './registry.js';
import { ShortcutReference } from './shortcut-reference.js';
import { platforms } from './shortcuts.js';

const idsOf = (attribute: string): string[] =>
  [...document.querySelectorAll(`[${attribute}]`)].map(
    (entry) => entry.getAttribute(attribute) ?? '',
  );

const commandRow = (id: string): HTMLElement =>
  document.querySelector(`[data-command-id="${id}"]`) ?? document.body;

const contextualRow = (id: string): HTMLElement =>
  document.querySelector(`[data-contextual-id="${id}"]`) ?? document.body;

const keysIn = (row: HTMLElement): readonly string[] =>
  [...row.querySelectorAll('kbd')].map((key) => key.textContent ?? '');

const situationTab = (name: string | RegExp): HTMLElement =>
  screen.getByRole('tab', { name });

const chosen = (): string | null =>
  screen.getByRole('tab', { selected: true }).textContent;

const select = (elementIds: readonly ElementId[]): void => {
  dispatch(Action.Select({ elementIds }));
};

const find = (text: string): void => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Filter' }), {
    target: { value: text },
  });
};

const opensOn = (elementIds: readonly ElementId[]): string | null => {
  select(elementIds);
  const { unmount } = render(<ShortcutReference onClose={() => undefined} />);
  const name = chosen();
  unmount();
  return name;
};

describe('ShortcutReference', () => {
  beforeEach(() => {
    modelStore.setState(initialState(canvasModel), true);
    resetTools();
  });

  it('opens on what the selection makes useful, naming the element', () => {
    expect(opensOn([])).toBe('Anywhere');
    expect(opensOn([actorElement])).toBe(
      canvasModel.elements.find(({ id }) => id === actorElement)?.name,
    );
    expect(opensOn([requestFlow])).toBe('A flow selected');
    expect(opensOn([actorElement, processElement])).toBe('Several selected');
  });

  it('lists every command and key that has a shortcut in one situation, and none without', () => {
    render(<ShortcutReference onClose={() => undefined} platform="apple" />);

    const commandIds: string[] = [];
    const contextualIds: string[] = [];
    for (const tab of screen.getAllByRole('tab')) {
      fireEvent.mouseDown(tab, { button: 0 });
      commandIds.push(...idsOf('data-command-id'));
      contextualIds.push(...idsOf('data-contextual-id'));
    }

    const withShortcut = commands
      .filter(({ shortcuts }) => shortcuts.length > 0)
      .map(({ id }) => id);
    expect(new Set(commandIds)).toEqual(new Set(withShortcut));
    expect(commandIds).toHaveLength(withShortcut.length);
    expect(new Set(contextualIds)).toEqual(
      new Set(contextualShortcuts.map(({ id }) => id)),
    );
    expect(contextualIds).toHaveLength(contextualShortcuts.length);
    expect(commandIds).not.toContain('export-pdf');
  });

  it('moves between situations by arrow key', async () => {
    const user = userEvent.setup();
    render(<ShortcutReference onClose={() => undefined} />);

    act(() => {
      situationTab('Anywhere').focus();
    });
    await user.keyboard('{ArrowDown}');

    expect(chosen()).toBe('Tools');
    expect(idsOf('data-command-id')).toContain('select-tool');
  });

  it('starts each situation at its first shortcut', () => {
    render(<ShortcutReference onClose={() => undefined} />);
    screen.getByRole('tabpanel').scrollTop = 40;

    fireEvent.mouseDown(situationTab('Tools'), { button: 0 });

    expect(screen.getByRole('tabpanel').scrollTop).toBe(0);
  });

  it('finds a command by its words or its key, and says what to select first', () => {
    render(<ShortcutReference onClose={() => undefined} platform="other" />);

    find('reverse');
    expect(idsOf('data-command-id')).toEqual(['reverse-flow']);
    expect(
      screen.getByRole('heading', { level: 3, name: 'Select a flow first' }),
    ).toBeTruthy();

    act(() => {
      select([requestFlow]);
    });
    expect(
      screen.getByRole('heading', { level: 3, name: 'A flow selected' }),
    ).toBeTruthy();

    find('ctrl d');
    expect(idsOf('data-command-id')).toContain('duplicate');

    find('zzzz');
    expect(idsOf('data-command-id')).toEqual([]);
    expect(screen.queryByRole('tab')).toBeNull();

    find('');
    expect(screen.getAllByRole('tab').length).toBeGreaterThan(0);
  });

  it.each(platforms)(
    'compacts complete arrow groups and retains %s alternatives',
    (platform) => {
      render(
        <ShortcutReference onClose={() => undefined} platform={platform} />,
      );
      expect(keysIn(commandRow('redo'))).toEqual(
        platform === 'apple' ? ['⇧⌘Z'] : ['Ctrl+Shift+Z', 'Ctrl+Y'],
      );
      expect(keysIn(commandRow('shortcut-reference'))).toEqual(['?', 'F1']);

      find('units');
      for (const id of ['move-selection', 'resize-selection', 'move-bend']) {
        expect(keysIn(contextualRow(id))).toEqual(['Arrow keys']);
        expect(keysIn(contextualRow(`${id}-far`))).toEqual(['Shift+Arrow']);
      }
      find('position');
      expect(keysIn(commandRow('edit-geometry'))).toEqual([
        platform === 'apple' ? '⇧P' : 'Shift+P',
      ]);
    },
  );

  it('focuses its heading and closes from Escape inside the panel', () => {
    const close = vi.fn<() => void>();
    render(<ShortcutReference onClose={close} />);
    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'Keyboard shortcuts',
    });

    expect(document.activeElement).toBe(heading);
    fireEvent.keyDown(heading, { key: 'Escape' });

    expect(close).toHaveBeenCalledOnce();
  });

  it(
    'opens from the menu and returns focus to its trigger',
    async () => {
      const user = userEvent.setup();
      render(<App />);
      const menu = screen.getByRole('button', { name: 'Menu' });

      await user.click(menu);
      await user.click(
        await screen.findByRole('menuitem', { name: 'Keyboard shortcuts' }),
      );

      expect(
        screen.getByRole('region', { name: 'Keyboard shortcuts' }),
      ).toBeTruthy();
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 2, name: 'Keyboard shortcuts' }),
      );

      await user.click(
        screen.getByRole('button', { name: 'Close keyboard shortcuts' }),
      );

      expect(
        screen.queryByRole('region', { name: 'Keyboard shortcuts' }),
      ).toBeNull();
      expect(document.activeElement).toBe(menu);
    },
    appTimeout,
  );

  it(
    'toggles from either registered key outside text fields',
    async () => {
      render(<App />);
      const menu = screen.getByRole('button', { name: 'Menu' });
      menu.focus();

      fireEvent.keyDown(menu, { key: '?', shiftKey: true });
      expect(
        await screen.findByRole('region', { name: 'Keyboard shortcuts' }),
      ).toBeTruthy();

      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'F1' });
      expect(
        screen.queryByRole('region', { name: 'Keyboard shortcuts' }),
      ).toBeNull();

      fireEvent.keyDown(menu, { key: 'F1' });
      expect(
        await screen.findByRole('region', { name: 'Keyboard shortcuts' }),
      ).toBeTruthy();

      fireEvent.keyDown(document.activeElement ?? document.body, {
        key: '?',
        shiftKey: true,
      });
      expect(
        screen.queryByRole('region', { name: 'Keyboard shortcuts' }),
      ).toBeNull();
    },
    appTimeout,
  );

  it(
    'leaves Escape outside the panel to the canvas command',
    async () => {
      render(<App />);
      const menu = screen.getByRole('button', { name: 'Menu' });

      fireEvent.keyDown(menu, { key: 'F1' });
      await screen.findByRole('region', { name: 'Keyboard shortcuts' });
      menu.focus();
      fireEvent.keyDown(menu, { key: 'Escape' });

      expect(
        screen.getByRole('region', { name: 'Keyboard shortcuts' }),
      ).toBeTruthy();
    },
    appTimeout,
  );
});
