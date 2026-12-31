import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import { Action } from '../store/actions.js';
import { actorElement, processElement } from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { openCanvas } from './canvas.fixtures.js';
import { DiagramCanvas } from './diagram-canvas.js';
import { selectTool } from './tools.js';

const node = (id: string): HTMLElement => {
  const drawn = document.querySelector<HTMLElement>(`[data-id="${id}"]`);
  if (drawn === null) {
    throw new Error(`${id} is not drawn`);
  }
  return drawn;
};

const items = (): (string | undefined)[] =>
  screen
    .queryAllByRole('menuitem')
    .map((item) => item.querySelector('span')?.textContent ?? undefined);

const selected = () => modelStore.getState().selection;

const touch = (id: string, type: 'pointerDown' | 'pointerMove', x = 40) => {
  fireEvent[type](node(id), {
    button: 0,
    clientX: x,
    clientY: 40,
    isPrimary: true,
    pointerId: 1,
    pointerType: 'touch',
  });
};

const wait = (): void => {
  act(() => {
    vi.advanceTimersByTime(600);
  });
};

describe('ElementMenu', () => {
  beforeEach(() => {
    openCanvas([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens on a right click with what the menu of the element panel holds, and selects the element', () => {
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });

    const native = fireEvent.contextMenu(node(actorElement));

    expect(native).toBe(false);
    expect(selected()).toEqual([actorElement]);
    expect(
      screen.getByRole('menu', { name: 'Actions for Reader' }),
    ).toBeDefined();
    expect(items()).toEqual([
      'Rename',
      'Position and size',
      'Duplicate',
      'Delete from model',
    ]);
  });

  it('duplicates the one element, and hands focus to the copy however late it is drawn', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((draw) =>
      Number(
        setTimeout(() => {
          draw(performance.now());
        }, 50),
      ),
    );
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });
    fireEvent.contextMenu(node(actorElement));

    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }));

    const [copy, ...others] = selected();
    expect(others).toEqual([]);
    expect(copy).not.toBe(actorElement);
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(node(copy ?? ''));
    });
  });

  it('opens from Shift+F10 on the focused element, and Escape hands focus back to it', async () => {
    const user = userEvent.setup();
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });
    act(() => {
      node(processElement).focus();
    });

    await user.keyboard('{Shift>}{F10}{/Shift}');
    expect(items()).toContain('Position and size');
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).toBeNull();
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(node(processElement));
    });
  });

  it('opens on a second element pressed while the first has its menu', async () => {
    const user = userEvent.setup();
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });
    await user.pointer({ keys: '[MouseRight]', target: node(actorElement) });
    expect(screen.getByRole('menu', { name: /Reader$/u })).toBeDefined();

    fireEvent.pointerDown(node(processElement), { button: 2 });
    fireEvent.contextMenu(node(processElement));
    await act(async () => {
      await new Promise((settled) => {
        setTimeout(settled, 20);
      });
    });

    expect(screen.getByRole('menu', { name: /Studio$/u })).toBeDefined();
  });

  it('keeps several selected and offers what acts on them all', () => {
    openCanvas([actorElement, processElement]);
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });

    fireEvent.contextMenu(node(actorElement));

    expect(selected()).toEqual([actorElement, processElement]);
    expect(items()).toContain('Duplicate');
    expect(items()).not.toContain('Position and size');
  });

  it('stays shut for a second button pressed during a drag', () => {
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });

    fireEvent.contextMenu(node(actorElement), { buttons: 3 });
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.contextMenu(node(actorElement), { buttons: 1, ctrlKey: true });
    expect(screen.getByRole('menu')).toBeDefined();
  });

  it('leaves the browser its own menu off an element, under another tool, and in a field', () => {
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });

    expect(fireEvent.contextMenu(screen.getByTestId('canvas-container'))).toBe(
      true,
    );
    act(() => {
      selectTool('hand');
    });
    expect(fireEvent.contextMenu(node(actorElement))).toBe(true);
    act(() => {
      selectTool('select');
      dispatch(Action.Select({ elementIds: [actorElement] }));
      dispatch(
        Action.InlineEditing({
          editor: { kind: 'name', elementId: actorElement },
        }),
      );
    });
    expect(fireEvent.contextMenu(node(actorElement))).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  describe('by touch', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('opens on a press held still, whose release does not press what is under it', () => {
      render(<DiagramCanvas />, { wrapper: ReactFlowProvider });

      touch(actorElement, 'pointerDown');
      expect(screen.queryByRole('menu')).toBeNull();
      wait();

      expect(items()).toContain('Rename');
      const moved = vi.fn<() => void>();
      node(actorElement).addEventListener('touchmove', moved);
      fireEvent.touchMove(node(actorElement));
      expect(moved).not.toHaveBeenCalled();
      expect(fireEvent.touchEnd(node(actorElement))).toBe(false);
      expect(fireEvent.touchEnd(node(actorElement))).toBe(true);
    });

    it('opens nothing on a press held on a resize control', () => {
      render(<DiagramCanvas />, { wrapper: ReactFlowProvider });
      act(() => {
        dispatch(Action.Select({ elementIds: [actorElement] }));
      });
      const control = node(actorElement).querySelector(
        '.react-flow__resize-control',
      );
      expect(control).not.toBeNull();

      fireEvent.pointerDown(control ?? document.body, {
        button: 0,
        isPrimary: true,
        pointerId: 1,
        pointerType: 'touch',
      });
      wait();
      fireEvent.contextMenu(control ?? document.body);

      expect(screen.queryByRole('menu')).toBeNull();
    });

    it('opens nothing on a press that moves or lets go', () => {
      render(<DiagramCanvas />, { wrapper: ReactFlowProvider });

      touch(actorElement, 'pointerDown');
      touch(actorElement, 'pointerMove', 80);
      wait();
      touch(actorElement, 'pointerDown');
      fireEvent.pointerUp(node(actorElement), { pointerType: 'touch' });
      wait();

      expect(screen.queryByRole('menu')).toBeNull();
    });
  });
});
