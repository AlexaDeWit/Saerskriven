import type { ElementId } from '@saerskriven/model';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import { CommandSurfaceProvider } from '../commands/binding.js';
import { recordingSurface } from '../commands/commands.fixtures.js';
import { placeElement } from '../canvas/edits.js';
import {
  canvasModel,
  openCanvas,
  requestFlow,
} from '../canvas/canvas.fixtures.js';
import { DiagramCanvas } from '../canvas/diagram-canvas.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  actorElement,
  mainDiagram,
  newNote,
  newProcess,
  sampleModel,
  twoDiagramModel,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { chooseAction } from './panel.fixtures.js';
import { ThreatOverlay } from './threat-overlay.js';

const offeredFor = async (elementId: ElementId): Promise<string[]> => {
  const user = userEvent.setup();
  render(<ThreatOverlay />);
  act(() => {
    dispatch(Action.Select({ elementIds: [elementId] }));
  });
  await user.click(screen.getByRole('button', { name: /^Actions for/u }));
  const items = await screen.findAllByRole('menuitem');
  return items.map((item) => item.querySelector('span')?.textContent ?? '');
};

describe('the menu of an element panel', () => {
  it('offers what acts on the element, and Merge only while another of its kind is in the model', async () => {
    modelStore.setState(initialState(sampleModel), true);

    expect(await offeredFor(actorElement)).toEqual([
      'Rename',
      'Position and size',
      'Duplicate',
      'Widen pane',
      'Delete from model',
    ]);

    act(() => {
      modelStore.setState(
        { ...initialState(twoDiagramModel), selection: [actorElement] },
        true,
      );
    });

    expect(
      screen.getByRole('menuitem', { name: 'Merge an element into this one' }),
    ).toBeDefined();
  });

  it('offers no size for a flow', async () => {
    modelStore.setState(initialState(canvasModel), true);

    expect(await offeredFor(requestFlow)).not.toContain('Position and size');
  });

  it('offers no rename over a text note, which draws prose rather than a name', async () => {
    const note = newNote('text-note', 'The studio opens on this model.');
    modelStore.setState(initialState(sampleModel), true);
    dispatch(
      Action.AddElement({
        diagramId: mainDiagram,
        element: note,
        decimals: undefined,
      }),
    );

    expect(await offeredFor(note.id)).not.toContain('Rename');
  });

  it('opens a field over the canvas, and folds the drawer away from it', async () => {
    const user = userEvent.setup();
    modelStore.setState(initialState(sampleModel), true);
    render(
      <CommandSurfaceProvider surface={recordingSurface().surface}>
        <div data-selection-editor="">
          <input />
        </div>
        <ThreatOverlay />
      </CommandSurfaceProvider>,
    );
    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });

    await user.click(screen.getByRole('button', { name: /Expand pane$/u }));
    await chooseAction(user, 'Rename');

    expect(modelStore.getState().inlineEditor).toEqual({
      kind: 'name',
      elementId: actorElement,
    });
    expect(screen.getByRole('button', { name: /Expand pane$/u })).toBeDefined();
  });

  it('duplicates the element and shows the copy, folded away from the canvas, with focus on it', async () => {
    const user = userEvent.setup();
    openCanvas([actorElement]);
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });
    await user.click(screen.getByRole('button', { name: /Expand pane$/u }));

    await chooseAction(user, 'Duplicate');

    const [copy, ...others] = modelStore.getState().selection;
    expect(others).toEqual([]);
    expect(copy).not.toBe(actorElement);
    expect(screen.getByRole('button', { name: /Expand pane$/u })).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement?.getAttribute('data-id')).toBe(copy);
    });
  });

  it('leaves focus on the canvas once an undo takes the panel that held it away', async () => {
    modelStore.setState(initialState(sampleModel), true);
    render(
      <CommandSurfaceProvider surface={recordingSurface().surface}>
        <div className="react-flow" data-testid="canvas" tabIndex={-1} />
        <ThreatOverlay />
      </CommandSurfaceProvider>,
    );
    act(() => {
      placeElement(newProcess('added', 'Added'), 'pointer');
      dispatch(Action.InlineEditing({ editor: undefined }));
    });
    act(() => {
      screen.getByRole('button', { name: 'Close threats' }).focus();
    });

    await userEvent.setup().keyboard('{Control>}z{/Control}');

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByTestId('canvas'));
    });
  });

  it('leaves focus on the canvas once Delete from model takes the panel away', async () => {
    const user = userEvent.setup();
    modelStore.setState(initialState(sampleModel), true);
    render(
      <CommandSurfaceProvider surface={recordingSurface().surface}>
        <div className="react-flow" data-testid="canvas" tabIndex={-1} />
        <ThreatOverlay />
      </CommandSurfaceProvider>,
    );
    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });

    await chooseAction(user, 'Delete from model');

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByTestId('canvas'));
    });
  });
});
