import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { currentTool, resetTools } from '../canvas/tools.js';
import { initialState } from '../store/state.js';
import { placeholderModel } from '../store/store.fixtures.js';
import { modelStore } from '../store/store.js';
import { CommandSurfaceProvider } from './binding.js';
import { IconCommandButton } from './command-button.js';
import {
  drawnAs,
  iconOnly,
  recordingSurface,
  tooltipOnFocus,
} from './commands.fixtures.js';

describe('IconCommandButton', () => {
  beforeEach(() => {
    modelStore.setState(initialState(placeholderModel), true);
    resetTools();
  });

  it('takes its accessible name from the registry, the glyph carrying none', () => {
    render(
      <IconCommandButton command="zoom-in">
        <svg aria-hidden="true" />
      </IconCommandButton>,
    );

    expect(drawnAs(screen.getByRole('button', { name: 'Zoom in' }))).toEqual(
      iconOnly,
    );
  });

  it('says the command and its chord in a tooltip, on focus as well as on hover', async () => {
    render(
      <IconCommandButton command="fit-to-view">
        <svg aria-hidden="true" />
      </IconCommandButton>,
    );

    const { tooltip, label, chord } = await tooltipOnFocus('fit-to-view');
    expect(tooltip.textContent).toContain(label);
    expect(tooltip.textContent).toContain(chord);
  });

  it('runs the command against the surface it is mounted under', async () => {
    const user = userEvent.setup();
    const recording = recordingSurface();
    render(
      <CommandSurfaceProvider surface={recording.surface}>
        <IconCommandButton command="zoom-out">
          <svg aria-hidden="true" />
        </IconCommandButton>
      </CommandSurfaceProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Zoom out' }));

    expect(recording.asked).toEqual(['zoomOut']);
  });

  it('carries each of its chords as an ARIA binding', () => {
    render(
      <IconCommandButton command="redo">
        <svg aria-hidden="true" />
      </IconCommandButton>,
    );

    expect(
      screen
        .getByRole('button', { name: 'Redo' })
        .getAttribute('aria-keyshortcuts'),
    ).toBe('Control+Shift+Z Control+Y');
  });

  it('runs a toolbox command with no surface mounted at all', async () => {
    const user = userEvent.setup();
    render(
      <IconCommandButton command="actor-tool">
        <svg aria-hidden="true" />
      </IconCommandButton>,
    );

    await user.click(screen.getByRole('button', { name: 'Actor' }));

    expect(currentTool().active).toBe('actor');
  });

  it('reports whether a tool mode is active', () => {
    render(
      <IconCommandButton command="actor-tool" pressed>
        <svg aria-hidden="true" />
      </IconCommandButton>,
    );

    expect(
      screen
        .getByRole('button', { name: 'Actor' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });
});
