import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetTools } from '../canvas/tools.js';
import { paste, visit } from '../files/files.fixtures.js';
import { browserRestoreMark } from '../store/recovery-storage.js';
import { isDirty } from '../store/selectors.js';
import {
  FileLifecycle,
  initialState,
  placeholderModel,
} from '../store/state.js';
import { modelStore } from '../store/store.js';
import { appTimeout } from './app.fixtures.js';
import { App } from './app.js';
import { heldElements } from '../store/store.fixtures.js';

const build = vi.hoisted(() => ({ version: '1.2.3', tag: '' }));
vi.mock('../version.js', () => ({
  get studioVersion() {
    return build.version;
  },
  get studioReleaseTag() {
    return build.tag;
  },
  studioBuildId: 'spec',
}));

const processTool = (): HTMLElement =>
  screen.getByRole('button', { name: 'Process' });

const undoThroughMenu = async (
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> => {
  await user.click(screen.getByRole('button', { name: /^Menu/u }));
  await user.click(await screen.findByRole('menuitem', { name: 'Undo' }));
};

describe(
  'App',
  () => {
    beforeEach(() => {
      build.version = '1.2.3';
      build.tag = '';
      modelStore.setState(initialState(placeholderModel), true);
      resetTools();
    });

    afterEach(() => {
      visit('/');
      vi.restoreAllMocks();
    });

    it.each(['1.2.3', '1.2.3-beta.1'])(
      'shows release %s outside the menu without another link',
      (version) => {
        build.version = version;
        build.tag = `v${version}`;
        render(<App />);
        const badge = screen.getByTestId('studio-version');
        expect(badge.textContent).toBe(version);
        expect(badge.closest('a')).toBeNull();
        expect(screen.queryByRole('menu')).toBeNull();
      },
    );

    it('identifies development builds in the version badge', () => {
      render(<App />);
      expect(screen.getByTestId('studio-version').textContent).toBe(
        `${build.version} (development)`,
      );
    });

    it('names the page with a level-one heading', () => {
      render(<App />);
      expect(
        screen.getByRole('heading', { level: 1 }).textContent?.trim(),
      ).not.toBe('');
    });

    it('shows an edit placed with the toolbox and takes it back through the menu', async () => {
      const user = userEvent.setup();
      render(<App />);
      expect(heldElements()).toBe(3);

      await user.click(processTool());
      const canvas = screen.getByTestId('rf__wrapper');
      fireEvent.pointerDown(canvas, {
        button: 0,
        clientX: 100,
        clientY: 100,
        isPrimary: true,
        pointerId: 1,
      });
      fireEvent.pointerUp(canvas, {
        button: 0,
        clientX: 100,
        clientY: 100,
        isPrimary: false,
        pointerId: 2,
      });
      expect(heldElements()).toBe(3);
      fireEvent.pointerUp(canvas, {
        button: 0,
        clientX: 100,
        clientY: 100,
        isPrimary: true,
        pointerId: 1,
      });
      expect(heldElements()).toBe(4);

      await undoThroughMenu(user);
      expect(heldElements()).toBe(3);
    });

    it('opens normally on an address holding a retired share fragment, and reads nothing from it', async () => {
      const fetches = vi.spyOn(globalThis, 'fetch');
      visit('/#share=1.G2QAAIDdj3Yn');
      render(<App />);
      paste('#share=1.C4KAAMWdZsKX');
      await act(
        () =>
          new Promise<void>((settle) => {
            setTimeout(settle, 50);
          }),
      );

      const state = modelStore.getState();
      expect(state.present).toBe(placeholderModel);
      expect(state.file).toEqual(FileLifecycle.NoFile());
      expect(isDirty(state)).toBe(false);
      expect(state.lastFailure).toBeUndefined();
      expect(screen.getByTestId('failure-notice').textContent).toBe('');
      expect(screen.getByTestId('loss-report').textContent).toBe('');
      expect(screen.queryByRole('menu')).toBeNull();
      expect(screen.queryByRole('menuitem')).toBeNull();
      expect(fetches).not.toHaveBeenCalled();
    });

    it('lowers the restore mark once the studio it drew has stood', async () => {
      browserRestoreMark.raise();
      render(<App />);
      expect(browserRestoreMark.raised()).toBe(true);

      await vi.waitFor(() => {
        expect(browserRestoreMark.raised()).toBe(false);
      }, appTimeout);
    });
  },
  appTimeout,
);
