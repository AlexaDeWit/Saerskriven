import type { ElementId } from '@saerskriven/model';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CommandSurfaceProvider } from '../commands/binding.js';
import { recordingSurface } from '../commands/commands.fixtures.js';
import { requestFlow, canvasModel } from '../canvas/canvas.fixtures.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  actorElement,
  mainDiagram,
  newNote,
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

  it('opens the name of the element in a field', async () => {
    const user = userEvent.setup();
    modelStore.setState(initialState(sampleModel), true);
    render(
      <CommandSurfaceProvider surface={recordingSurface().surface}>
        <ThreatOverlay />
      </CommandSurfaceProvider>,
    );
    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });

    await chooseAction(user, 'Rename');

    expect(modelStore.getState().inlineEditor).toEqual({
      kind: 'name',
      elementId: actorElement,
    });
  });
});
