import type { ElementId } from '@saerskriven/model';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import { Action } from '../store/actions.js';
import {
  actorElement,
  heldElements,
  processElement,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { openCanvas } from './canvas.fixtures.js';
import { currentConnecting, startFlow } from './connecting.js';
import { DiagramCanvas } from './diagram-canvas.js';
import { FlowTargetChooser } from './flow-target-chooser.js';
import { followKeyboardDrawing } from './keyboard-moves.js';

const card = (): HTMLElement =>
  screen.getByRole('region', { name: 'Flow from Reader to' });

const target = (name: string): HTMLElement =>
  screen.getByRole('button', { name });

const offered = (): (string | null)[] =>
  screen.getAllByRole('listitem').map(({ textContent }) => textContent);

const show = (): void => {
  render(
    <>
      <button type="button">Elsewhere</button>
      <FlowTargetChooser panelCover={0} />
    </>,
    { wrapper: ReactFlowProvider },
  );
  act(startFlow);
};

describe('FlowTargetChooser', () => {
  beforeEach(() => {
    openCanvas([actorElement]);
  });

  it('is headed with where the flow runs from, and opens with focus on the first target, the source left out', () => {
    show();

    expect(card()).toBeDefined();
    expect(offered()).not.toContain('Reader');
    expect(document.activeElement).toBe(
      screen.getAllByRole('listitem')[0].firstChild,
    );
  });

  it('draws the flow to the target pressed', async () => {
    const user = userEvent.setup();
    show();

    await user.click(target('Studio'));

    expect(heldElements()).toBe(7);
    expect(screen.queryByRole('list')).toBeNull();
    expect(currentConnecting().open).toBe(false);
  });

  it('finds a target from what is typed on the list, and Enter draws the flow to the closest', async () => {
    const user = userEvent.setup();
    show();

    await user.keyboard('stud');
    expect(offered()).toEqual(['Studio']);
    expect(currentConnecting().towards).toBe(processElement);
    await user.keyboard('{Enter}');

    expect(heldElements()).toBe(7);
  });

  it.each([
    { input: 'Enter on the list', keys: '{Enter}', told: 1 },
    { input: 'Space on the list', keys: ' ', told: 1 },
    { input: 'Enter on what is typed', keys: 'stud{Enter}', told: 1 },
    { input: 'a press', keys: undefined, told: 0 },
  ])(
    'asks for the flow drawn with $input to be brought into view $told times',
    async ({ keys, told }) => {
      const user = userEvent.setup();
      const drawing = vi.fn<(elementId: ElementId) => void>();
      const release = followKeyboardDrawing(drawing);
      show();

      if (keys === undefined) {
        await user.click(target('Studio'));
      } else {
        await user.keyboard(keys);
      }
      release();

      expect(heldElements()).toBe(7);
      expect(drawing.mock.calls).toEqual(
        modelStore
          .getState()
          .selection.slice(0, told)
          .map((flow) => [flow]),
      );
      expect(drawing).toHaveBeenCalledTimes(told);
    },
  );

  it('says so where there is nothing to draw a flow to', () => {
    act(() => {
      dispatch(
        Action.RemoveElements({
          elementIds: modelStore
            .getState()
            .present.elements.map(({ id }) => id)
            .filter((id) => id !== actorElement),
          decimals: undefined,
        }),
      );
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });
    show();

    expect(card().textContent).toContain('nothing else to draw a flow to');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('draws nothing on Enter while no target matches', async () => {
    const user = userEvent.setup();
    show();

    await user.keyboard('zzz{Enter}');

    expect(heldElements()).toBe(6);
    expect(currentConnecting()).toMatchObject({
      open: true,
      towards: undefined,
    });
  });

  it('keeps Escape after a press on its heading', async () => {
    const user = userEvent.setup();
    show();

    await user.click(screen.getByRole('heading', { name: /^Flow from/u }));
    await user.keyboard('{Escape}');

    expect(currentConnecting().open).toBe(false);
  });

  it('ends the flow on Escape, on a press elsewhere, when focus leaves, and when its source goes', async () => {
    const user = userEvent.setup();
    show();
    await user.keyboard('{Escape}');
    expect(currentConnecting().open).toBe(false);

    act(startFlow);
    await user.click(target('Elsewhere'));
    expect(currentConnecting().open).toBe(false);

    act(startFlow);
    act(() => {
      target('Elsewhere').focus();
    });
    expect(currentConnecting().open).toBe(false);

    act(startFlow);
    act(() => {
      dispatch(
        Action.RemoveElements({
          elementIds: [actorElement],
          decimals: undefined,
        }),
      );
    });
    expect(currentConnecting().open).toBe(false);
    expect(heldElements()).toBeLessThan(6);
  });

  it('draws the flow to the target the list is on, on the canvas and not in the model', async () => {
    const user = userEvent.setup();
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });
    expect(screen.queryByTestId('flow-preview')).toBeNull();
    act(startFlow);
    await user.hover(target('Studio'));

    expect(
      screen.getByTestId('flow-preview').querySelector('path'),
    ).not.toBeNull();
    expect(heldElements()).toBe(6);

    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('flow-preview')).toBeNull();
  });
});
