import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ElementId } from '@saerskriven/model';
import {
  drawnAs,
  iconOnly,
  runRegistered,
  tooltipOnFocus,
} from '../commands/commands.fixtures.js';
import { withLanguage } from '../messages/locale.fixtures.js';
import { Action } from '../store/actions.js';
import { drawnElementById } from '../store/selectors.js';
import { FileLifecycle } from '../store/state.js';
import {
  actorElement,
  foreignSource,
  mainDiagram,
  processElement,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { AccentBar } from './accent-bar.js';
import { currentAnnouncement, resetAnnouncements } from './announcements.js';
import {
  boundaryElement,
  canvasModel,
  noteElement,
  openCanvas,
  requestFlow,
} from './canvas.fixtures.js';

const names = [
  'No accent',
  'Strong accent 1',
  'Strong accent 2',
  'Strong accent 3',
  'Strong accent 4',
  'Light accent 1',
  'Light accent 2',
  'Light accent 3',
  'Light accent 4',
];

const swatches = (): HTMLElement[] => screen.getAllByRole('button');

const swatch = (name: string): HTMLElement =>
  screen.getByRole('button', { name });

const pressed = (): (string | null)[] =>
  swatches()
    .filter((control) => control.getAttribute('aria-pressed') === 'true')
    .map((control) => control.getAttribute('aria-label'));

const accentOf = (id: ElementId) =>
  drawnElementById(modelStore.getState(), id)?.accent;

const accentable = [actorElement, requestFlow, boundaryElement, noteElement];

describe('AccentBar', () => {
  it('offers no accent, the four strong keys and the four light ones, in that order, each as an icon button', () => {
    openCanvas([actorElement]);
    render(<AccentBar />);

    expect(
      swatches().map((control) => control.getAttribute('aria-label')),
    ).toEqual(names);
    for (const control of swatches()) {
      expect(drawnAs(control)).toEqual(iconOnly);
    }
    expect(screen.getByRole('toolbar', { name: 'Accent' })).toBeDefined();
  });

  it('is disabled while nothing is selected', () => {
    openCanvas([]);
    render(<AccentBar />);

    expect(
      swatches().filter((control) => !control.hasAttribute('disabled')),
    ).toEqual([]);
    expect(pressed()).toEqual([]);
  });

  it('gives the key to every selected element, flow and note as one undo step', async () => {
    openCanvas(accentable);
    const user = userEvent.setup();
    render(<AccentBar />);

    await user.click(swatch('Strong accent 2'));

    expect(accentable.map(accentOf)).toEqual(['s2', 's2', 's2', 's2']);
    expect(accentOf(processElement)).toBeUndefined();
    expect(modelStore.getState().past).toHaveLength(1);
    expect(modelStore.getState().lastFailure).toBeUndefined();
    expect(modelStore.getState().selection).toEqual(accentable);
    act(() => {
      dispatch(Action.Undo());
    });
    expect(modelStore.getState().present).toBe(canvasModel);
  });

  it('presses the swatch the selection holds, No accent where it holds none, and none where it is mixed', async () => {
    openCanvas(accentable);
    const user = userEvent.setup();
    render(<AccentBar />);
    expect(pressed()).toEqual(['No accent']);

    await user.click(swatch('Light accent 3'));
    expect(pressed()).toEqual(['Light accent 3']);

    act(() => {
      dispatch(
        Action.SetAccent({
          diagramId: mainDiagram,
          elementIds: [requestFlow],
          accent: 's1',
        }),
      );
    });
    expect(pressed()).toEqual([]);

    act(() => {
      dispatch(Action.Select({ elementIds: [requestFlow, noteElement] }));
    });
    expect(pressed()).toEqual([]);

    act(() => {
      dispatch(Action.Select({ elementIds: [noteElement, actorElement] }));
    });
    expect(pressed()).toEqual(['Light accent 3']);
  });

  it('clears every selected accent with No accent, as one undo step', async () => {
    openCanvas(accentable);
    const user = userEvent.setup();
    render(<AccentBar />);
    await user.click(swatch('Strong accent 4'));

    await user.click(swatch('No accent'));

    expect(accentable.map(accentOf)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(modelStore.getState().present).toEqual(canvasModel);
    expect(modelStore.getState().past).toHaveLength(2);
  });

  it('applies a key with Enter on its swatch', async () => {
    openCanvas([actorElement]);
    const user = userEvent.setup();
    render(<AccentBar />);
    swatch('Light accent 1').focus();

    await user.keyboard('{Enter}');

    expect(accentOf(actorElement)).toBe('l1');
  });

  it('names a swatch in its tooltip, and declares no shortcut for it', async () => {
    openCanvas([actorElement]);
    render(<AccentBar />);

    const { tooltip, label, chord } = await tooltipOnFocus('accent-s3');
    expect(chord).toBe('');
    expect(tooltip.textContent).toBe(label);
    expect(swatch(label).hasAttribute('aria-keyshortcuts')).toBe(false);
  });
});

/** Selects the actor, accented `accent` if given, in a Threat Dragon file. */
const openedAsThreatDragon = (accent?: 's2') => {
  openCanvas([actorElement]);
  if (accent !== undefined) {
    dispatch(
      Action.SetAccent({
        diagramId: mainDiagram,
        elementIds: [actorElement],
        accent,
      }),
    );
  }
  modelStore.setState({
    file: FileLifecycle.Opened({ name: 'model.json', source: foreignSource }),
  });
};

describe('the accent bar while a Threat Dragon file is open', () => {
  it('is left off while the selection holds no accent', () => {
    openedAsThreatDragon();
    render(<AccentBar />);

    expect(screen.queryByRole('toolbar')).toBeNull();
  });

  it('gives no accent from its command, and the announcement says why and that Convert keeps one', () => {
    openedAsThreatDragon();
    resetAnnouncements();
    const before = modelStore.getState().present;

    runRegistered('accent-s2');

    expect(modelStore.getState().present).toBe(before);
    expect(currentAnnouncement().message).toBe(
      'No accent given: a Threat Dragon JSON file does not keep accents. Convert to a Saerskriven model to give accents.',
    );
  });

  it('clears an accent from its command, saying nothing of the file', () => {
    openedAsThreatDragon('s2');
    resetAnnouncements();

    runRegistered('accent-none');

    expect(accentOf(actorElement)).toBeUndefined();
    expect(currentAnnouncement().message).toBe('');
  });

  it('offers No accent alone, saying why, where the selection holds one, and stays while focus is in it', async () => {
    openedAsThreatDragon('s2');
    const user = userEvent.setup();
    render(<AccentBar />);

    expect(
      swatches()
        .filter((control) => control.closest('[role="toolbar"]') !== null)
        .map((control) => control.getAttribute('aria-label')),
    ).toEqual(['No accent']);
    expect(screen.getByTestId('not-kept').textContent).toContain(
      'Not kept in a Threat Dragon JSON file',
    );
    expect(
      screen.getByRole('button', { name: 'Convert to a Saerskriven model' }),
    ).toBeDefined();

    await user.click(swatch('No accent'));

    expect(accentOf(actorElement)).toBeUndefined();
    expect(pressed()).toEqual(['No accent']);
    act(() => {
      swatch('No accent').blur();
    });
    expect(screen.queryByRole('toolbar')).toBeNull();
  });
});

describe.each([
  [
    'fr-CA',
    'Accentuation',
    ['Aucune accentuation', 'Accentuation forte 1', 'Accentuation légère 4'],
  ],
  ['sv', 'Accent', ['Ingen accent', 'Stark accent 1', 'Lätt accent 4']],
] as const)('the accent bar in %s', (locale, region, [none, strong, light]) => {
  withLanguage(locale);

  it('names the row and each swatch in that language', () => {
    openCanvas([actorElement]);
    render(<AccentBar />);

    expect(screen.getByRole('toolbar', { name: region })).toBeDefined();
    const labels = swatches().map((control) =>
      control.getAttribute('aria-label'),
    );
    expect(labels).toHaveLength(names.length);
    expect(new Set(labels).size).toBe(names.length);
    expect([labels.at(0), labels.at(1), labels.at(-1)]).toEqual([
      none,
      strong,
      light,
    ]);
  });
});
