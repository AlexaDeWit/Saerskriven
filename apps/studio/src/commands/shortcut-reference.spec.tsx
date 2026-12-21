import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../app/app.js';
import { appTimeout } from '../app/app.fixtures.js';
import { resetTools } from '../canvas/tools.js';
import { initialState, placeholderModel } from '../store/state.js';
import { modelStore } from '../store/store.js';
import {
  contextualGroups,
  contextualShortcuts,
} from './contextual-shortcuts.js';
import { activeTranslator } from '../messages/locale.js';
import { commands } from './registry.js';
import { commandGroups } from './table.js';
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

describe('ShortcutReference', () => {
  beforeEach(() => {
    modelStore.setState(initialState(placeholderModel), true);
    resetTools();
  });

  it('renders every metadata entry exactly once with platform spelling', () => {
    render(<ShortcutReference onClose={() => undefined} platform="apple" />);

    const { t } = activeTranslator();
    const triggers = [...commandGroups, ...contextualGroups].map((group) =>
      screen.getByRole('button', { name: t(group) }),
    );
    for (const trigger of triggers) {
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(trigger);
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
    }

    const commandIds = idsOf('data-command-id');
    const contextualIds = idsOf('data-contextual-id');
    expect(commandIds).toHaveLength(commands.length);
    expect(new Set(commandIds)).toEqual(
      new Set(commands.map((command) => command.id)),
    );
    expect(contextualIds).toHaveLength(contextualShortcuts.length);
    expect(new Set(contextualIds)).toEqual(
      new Set(contextualShortcuts.map((entry) => entry.id)),
    );
    expect(within(commandRow('save')).getByText('⌘S')).toBeTruthy();
    expect(keysIn(commandRow('shortcut-reference'))).toEqual(['?', 'F1']);
    expect(keysIn(commandRow('model-panel'))).toEqual(['M']);
    expect(keysIn(commandRow('threat-register'))).toEqual(['R']);
    expect(
      within(commandRow('export-pdf')).getByText('No shortcut'),
    ).toBeTruthy();
    expect(keysIn(contextualRow('select-canvas-item'))).toEqual([
      'Enter',
      'Spacebar',
    ]);
    expect(within(commandRow('add-bend')).getByText('+')).toBeTruthy();
    expect(keysIn(contextualRow('choose-bend-segment'))).toEqual([
      'Left arrow',
      'Right arrow',
    ]);
    expect(keysIn(contextualRow('remove-bend'))).toEqual([
      'Delete',
      'Backspace',
    ]);
  });

  it('lists one Open and Share among the file commands, and no Import', () => {
    render(<ShortcutReference onClose={() => undefined} platform="other" />);

    fireEvent.click(
      screen.getByRole('button', {
        name: activeTranslator().t('commands.group-file'),
      }),
    );

    expect(idsOf('data-command-id')).toEqual([
      'open',
      'save',
      'save-as',
      'convert',
      'export-diagram',
      'export-register',
      'export-markdown-complete',
      'export-typst',
      'export-pdf',
      'export-png',
      'share',
      'share-diagram',
      'close-file',
    ]);
  });

  it.each(platforms)(
    'compacts complete arrow groups and retains %s alternatives',
    (platform) => {
      render(
        <ShortcutReference onClose={() => undefined} platform={platform} />,
      );
      for (const name of ['Canvas editing', 'Flow route', 'Edit', 'View']) {
        fireEvent.click(screen.getByRole('button', { name }));
      }
      for (const id of ['move-selection', 'resize-selection', 'move-bend']) {
        expect(keysIn(contextualRow(id))).toEqual(['Arrow keys']);
        expect(keysIn(contextualRow(`${id}-far`))).toEqual(['Shift+Arrow']);
      }
      expect(keysIn(commandRow('redo'))).toEqual(
        platform === 'apple' ? ['⇧⌘Z'] : ['Ctrl+Shift+Z', 'Ctrl+Y'],
      );
      for (const [id, key] of [
        ['copy', 'C'],
        ['cut', 'X'],
        ['paste', 'V'],
        ['reset-zoom', '1'],
      ]) {
        expect(keysIn(commandRow(id))).toEqual([
          `${platform === 'apple' ? '⌘' : 'Ctrl+'}${key}`,
        ]);
      }
    },
  );

  it.each(platforms)(
    'writes the selection cards’ Shift chords as %s writes them',
    (platform) => {
      render(
        <ShortcutReference onClose={() => undefined} platform={platform} />,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      const shifted = platform === 'apple' ? '⇧' : 'Shift+';
      for (const [id, key] of [
        ['edit-geometry', 'P'],
        ['reconnect-source', 'S'],
        ['reconnect-target', 'T'],
        ['toggle-flow-direction', 'D'],
        ['reverse-flow', 'R'],
        ['toggle-boundary-shape', 'B'],
      ]) {
        expect(keysIn(commandRow(id))).toEqual([`${shifted}${key}`]);
      }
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
