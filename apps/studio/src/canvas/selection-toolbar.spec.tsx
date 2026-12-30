import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import type { ElementId } from '@saerskriven/model';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import { actorElement, processElement } from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { button } from '../ui/ui.fixtures.js';
import { canvasModel, openCanvas, requestFlow } from './canvas.fixtures.js';
import { DiagramCanvas } from './diagram-canvas.js';
import { SelectionToolbar } from './selection-toolbar.js';
import { resetTools, selectTool } from './tools.js';

const toolbar = (name: string): HTMLElement | null =>
  screen.queryByRole('group', { name });

const selecting = (elementIds: readonly ElementId[]): void => {
  act(() => {
    dispatch(Action.Select({ elementIds }));
  });
};

describe('SelectionToolbar', () => {
  beforeEach(() => {
    modelStore.setState(initialState(canvasModel), true);
    resetTools();
    render(
      <ReactFlowProvider>
        <div className="react-flow" data-testid="canvas" tabIndex={-1} />
        <SelectionToolbar panelCover={0} />
      </ReactFlowProvider>,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows while several are selected with the Select tool, and says how many', () => {
    expect(screen.queryByRole('group')).toBeNull();
    selecting([actorElement]);
    expect(screen.queryByRole('group')).toBeNull();

    selecting([actorElement, processElement]);
    expect(toolbar('2 selected')).not.toBeNull();

    selecting([actorElement, processElement, requestFlow]);
    expect(toolbar('3 selected')).not.toBeNull();

    act(() => {
      selectTool('hand');
    });
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('turns off what needs more elements, counting no flow as one', () => {
    selecting([actorElement, requestFlow]);
    expect(button('Align left')).toHaveProperty('disabled', true);
    expect(button('Distribute vertically')).toHaveProperty('disabled', true);

    selecting([actorElement, processElement, requestFlow]);
    expect(button('Align left')).toHaveProperty('disabled', false);
    expect(button('Distribute vertically')).toHaveProperty('disabled', true);
  });

  it('is one Tab stop, and aligns the selection', async () => {
    const user = userEvent.setup();
    selecting([actorElement, processElement]);

    await user.tab();
    expect(document.activeElement).toBe(button('Align left'));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(button('Align centres'));

    const before = modelStore.getState().present;
    await user.keyboard('{Enter}');
    expect(modelStore.getState().present).not.toBe(before);
  });

  it('keeps Duplicate in its menu, which hands focus to the first copy however late it is drawn', async () => {
    const user = userEvent.setup();
    act(() => {
      openCanvas([actorElement, processElement]);
    });
    cleanup();
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((draw) =>
      Number(
        setTimeout(() => {
          draw(performance.now());
        }, 50),
      ),
    );

    await user.click(button('Actions for the selection'));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Duplicate' }),
    );

    const [copy] = modelStore.getState().selection;
    expect(copy).not.toBe(actorElement);
    await waitFor(() => {
      expect(document.activeElement?.getAttribute('data-id')).toBe(copy);
    });
  });

  it('hands focus back to the button of its menu where nothing was chosen', async () => {
    const user = userEvent.setup();
    selecting([actorElement, processElement]);
    await user.click(button('Actions for the selection'));
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(document.activeElement).toBe(button('Actions for the selection'));
    });
  });

  it('keeps the other commands on the selection in its menu', async () => {
    const user = userEvent.setup();
    selecting([actorElement, processElement]);

    await user.click(button('Actions for the selection'));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Delete from model' }),
    );

    expect(
      modelStore.getState().present.elements.map(({ id }) => id),
    ).not.toContain(actorElement);
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('leaves focus on the canvas when it goes away with it', () => {
    selecting([actorElement, processElement]);
    button('Align left').focus();

    selecting([actorElement]);

    expect(document.activeElement).toBe(screen.getByTestId('canvas'));
  });
});
