import * as panelSelectors from './threats.js';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  actorElement,
  mainDiagram,
  nativeSource,
  processElement,
  sampleModel,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { focusThreatPanel, toggleModelPanel } from './panel-focus.js';
import { addThreatWord, chooseAction } from './panel.fixtures.js';
import { ThreatOverlay } from './threat-overlay.js';
import { detailsTab, textbox } from '../ui/ui.fixtures.js';
import { softHyphen } from '@saerskriven/model/fixtures';

const panel = () => screen.queryByRole('region', { name: 'Threats' });

const showModelPanel = (): void => {
  act(() => {
    dispatch(Action.ShowModelPanel());
  });
};

const modelPanel = () => screen.queryByRole('region', { name: 'Model' });

const registerLine = (): HTMLElement =>
  screen.getByRole('button', { name: /^Threat register \d+/u });

const description = (): HTMLElement =>
  screen.getByRole('textbox', { name: 'Description' });

const select = (elementId = actorElement): void => {
  act(() => {
    dispatch(Action.Select({ elementIds: [elementId] }));
  });
};

const refuseADraft = async (
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> => {
  await user.click(screen.getByRole('button', { name: /A reader edits/u }));
  await user.click(description());
  await user.keyboard(`Pasted${softHyphen}prose`);
  await user.click(screen.getByRole('button', { name: /A reader edits/u }));
};

const edits = () => screen.getByRole('button', { name: /A reader edits/u });

describe('ThreatOverlay', () => {
  beforeEach(() => {
    modelStore.setState(initialState(sampleModel), true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('draws no panel while nothing is selected, and one on the element selected', () => {
    render(<ThreatOverlay />);
    expect(panel()).toBeNull();

    select();

    expect(screen.getByRole('heading', { name: 'Reader' })).toBeDefined();
  });

  it('opens every selection on its Threats tab', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    select();
    await user.click(detailsTab());

    select(processElement);

    expect(
      screen.getByRole('tab', { selected: true }).textContent,
    ).not.toContain('Details');
    expect(addThreatWord()).toBeDefined();
  });

  it('takes the panel away again when the selection clears', () => {
    render(<ThreatOverlay />);
    select();

    act(() => {
      dispatch(Action.Select({ elementIds: [] }));
    });

    expect(panel()).toBeNull();
  });

  it('leaves focus where it was when a panel opens', () => {
    render(<ThreatOverlay />);

    select();

    expect(document.activeElement).toBe(document.body);
  });

  it('moves focus in when it is asked for, and opens a panel Escape closed', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    select();

    act(() => {
      expect(focusThreatPanel()).toBe(true);
    });
    expect(document.activeElement).toBe(addThreatWord());

    await user.keyboard('{Escape}');
    expect(panel()).toBeNull();
    expect(modelStore.getState().selection).toEqual([actorElement]);

    act(() => {
      expect(focusThreatPanel()).toBe(true);
    });

    expect(document.activeElement).toBe(addThreatWord());
  });

  it('stays closed while the element it was closed on is edited', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    select();
    act(() => {
      expect(focusThreatPanel()).toBe(true);
    });
    await user.keyboard('{Escape}');

    act(() => {
      dispatch(
        Action.MoveElement({
          diagramId: mainDiagram,
          elementId: actorElement,
          offset: { x: 20, y: 0 },
          decimals: undefined,
        }),
      );
    });

    expect(panel()).toBeNull();
  });

  it('is asked for nothing while no panel is open', () => {
    render(<ThreatOverlay />);

    expect(focusThreatPanel()).toBe(false);
  });

  it('opens the threat that was open again, after Escape and after another selection, until it is folded', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    select();
    await user.click(edits());

    await user.keyboard('{Escape}');
    expect(panel()).toBeNull();
    act(() => {
      focusThreatPanel();
    });
    expect(edits().getAttribute('aria-expanded')).toBe('true');
    select(processElement);
    select();
    expect(edits().getAttribute('aria-expanded')).toBe('true');

    await user.click(edits());
    select(processElement);
    select();
    expect(edits().getAttribute('aria-expanded')).toBe('false');
  });

  it('puts a refused draft back when its element is selected again', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    select();
    await refuseADraft(user);
    expect(screen.getByDisplayValue(`Pasted${softHyphen}prose`)).toBeDefined();

    select(processElement);
    expect(screen.queryByDisplayValue(`Pasted${softHyphen}prose`)).toBeNull();
    select();

    expect(screen.getByDisplayValue(`Pasted${softHyphen}prose`)).toBeDefined();
    expect(description().getAttribute('aria-invalid')).toBe('true');
  });

  it('keeps a refused draft through a panel Escape closed', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    select();
    await refuseADraft(user);

    await user.keyboard('{Escape}');
    expect(panel()).toBeNull();
    act(() => {
      expect(focusThreatPanel()).toBe(true);
    });

    expect(screen.getByDisplayValue(`Pasted${softHyphen}prose`)).toBeDefined();
  });

  it('drops the drafts of a file that was closed, so the next open starts on the model', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    select();
    await refuseADraft(user);

    act(() => {
      dispatch(Action.Closed({ locale: 'en-CA' }));
    });
    act(() => {
      dispatch(
        Action.Opened({
          model: sampleModel,
          name: 'store-fixture.yaml',
          source: nativeSource,
          divergences: [],
        }),
      );
    });
    select();
    await user.click(screen.getByRole('button', { name: /A reader edits/u }));

    expect(description()).toHaveProperty('value', '');
  });

  it('drops what the model panel was adding when another tab opens another file', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    showModelPanel();
    await user.click(screen.getByRole('button', { name: 'Add threat' }));
    await user.keyboard('Half a tit');

    act(() => {
      modelStore.setState(({ sitting }) => ({ sitting: sitting + 1 }));
    });

    expect(modelPanel()).not.toBeNull();
    expect(screen.queryByDisplayValue('Half a tit')).toBeNull();
  });

  it('drops the draft the panel corrected, so the element opens on the model again', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    select();
    await refuseADraft(user);

    await user.clear(description());
    await user.keyboard('Pasted prose');
    await user.click(screen.getByRole('button', { name: /A reader edits/u }));
    select(processElement);
    select();

    expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull();
    expect(modelStore.getState().present.threats[0].description).toBe(
      'Pasted prose',
    );
  });
  it('shows the model panel in place of the selection panel, clearing the selection, and opens it with nothing selected', () => {
    render(<ThreatOverlay />);
    act(() => {
      dispatch(Action.ShowModelPanel());
    });
    expect(modelPanel()).not.toBeNull();
    act(() => {
      dispatch(Action.HideModelPanel());
    });
    select();

    act(() => {
      dispatch(Action.ShowModelPanel());
    });

    expect(panel()).toBeNull();
    expect(modelPanel()).not.toBeNull();
    expect(modelStore.getState().selection).toEqual([]);
  });

  it('widens the model panel, and keeps a refused draft through closing and opening it again', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    showModelPanel();
    await chooseAction(user, 'Widen pane');
    expect(modelPanel()?.getAttribute('data-wide')).toBe('true');

    await user.click(textbox('Model description'));
    await user.keyboard(`Pasted${softHyphen}prose`);
    await user.click(textbox('Model title'));
    act(() => {
      dispatch(Action.HideModelPanel());
    });
    showModelPanel();

    expect(
      screen
        .getByDisplayValue(`Pasted${softHyphen}prose`)
        .getAttribute('aria-invalid'),
    ).toBe('true');
  });

  it('draws no panel over several selected elements', () => {
    render(<ThreatOverlay />);
    select();
    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement, processElement] }));
    });

    expect(panel()).toBeNull();
  });

  it('gives way to the selection panel when an element is selected', () => {
    render(<ThreatOverlay />);
    act(() => {
      dispatch(Action.ShowModelPanel());
    });

    select();

    expect(modelPanel()).toBeNull();
    expect(panel()).not.toBeNull();
  });

  it('closes the model panel on Escape and on Close, handing focus to the canvas each time', async () => {
    const user = userEvent.setup();
    render(
      <>
        <div className="react-flow" data-testid="canvas" tabIndex={-1} />
        <ThreatOverlay />
      </>,
    );
    showModelPanel();
    await user.click(textbox('Model title'));
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(screen.getByTestId('canvas'));

    showModelPanel();
    await user.click(screen.getByRole('button', { name: 'Close model panel' }));
    expect(modelPanel()).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('canvas'));
  });

  it('focuses the line that leads to the threat register when the toggle opens the model panel, which has no tabs, and hands focus to the canvas when it closes it', () => {
    render(
      <>
        <div className="react-flow" data-testid="canvas" tabIndex={-1} />
        <ThreatOverlay />
      </>,
    );
    showModelPanel();
    expect(document.activeElement).toBe(document.body);

    act(() => {
      toggleModelPanel();
    });
    expect(modelPanel()).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('canvas'));

    act(() => {
      toggleModelPanel();
    });
    expect(document.activeElement).toBe(registerLine());
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('closes the model panel on Escape, which Focus threats does not open again', async () => {
    const user = userEvent.setup();
    render(<ThreatOverlay />);
    act(() => {
      dispatch(Action.ShowModelPanel());
    });
    expect(focusThreatPanel()).toBe(false);

    await user.click(textbox('Model title'));
    await user.keyboard('{Escape}');

    expect(modelPanel()).toBeNull();
    expect(modelStore.getState().modelPanel).toBe(false);
  });

  it('skips field rendering for canvas-only parent updates and still follows model edits', async () => {
    const user = userEvent.setup();
    const shown = render(<ThreatOverlay />);
    select(processElement);
    await user.click(detailsTab());
    expect(
      screen.queryByRole('combobox', { name: 'Web application' }),
    ).toBeNull();
    const labels = vi.spyOn(panelSelectors, 'elementHeading');
    for (let frame = 0; frame < 20; frame += 1)
      shown.rerender(<ThreatOverlay />);
    expect(labels).not.toHaveBeenCalled();
    act(() => {
      dispatch(
        Action.SetElementProperties({
          elementId: processElement,
          properties: { kind: 'process', isWebApplication: true },
        }),
      );
    });
    expect(
      screen.getByRole('combobox', { name: 'Web application' }).textContent,
    ).toContain('Yes');
    expect(labels).toHaveBeenCalled();
  });
});
