import { ReactFlowProvider } from '@xyflow/react';
import {
  canvasClassNames,
  canvasInteractionClassNames,
  flowEndNodeId,
  minimumNodeExtent,
} from '@saerskriven/canvas';
import {
  finger,
  mouseEvent,
  touchEvent,
  ViewKeepingMouseEvent,
} from '@saerskriven/canvas/fixtures';
import { locales } from '@saerskriven/i18n';
import { renderTerms } from '@saerskriven/render';
import { decimalsOf, diagramsOf } from '@saerskriven/model';
import {
  diagramId,
  elementId,
  elementIn,
  sharedModel,
} from '@saerskriven/model/fixtures';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  contextualShortcuts,
  type ContextualShortcutId,
} from '../commands/contextual-shortcuts.js';
import { recordingSurface } from '../commands/commands.fixtures.js';
import { CommandSurfaceProvider } from '../commands/binding.js';
import { commandById, runCommand } from '../commands/registry.js';
import {
  hostPlatform,
  shortcutLabelText,
  spellShortcuts,
  type ShortcutEntry,
} from '../commands/shortcuts.js';
import { activeTranslator, chooseLanguage } from '../messages/locale.js';
import { inLocale } from '../messages/messages.fixtures.js';
import { currentAnnouncement } from './announcements.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  boundaryCurve,
  boundaryElement,
  canvasModel,
  clickSuppressionLifted,
  curvedCanvasModel,
  flaggedCanvasModel,
  laidOutNode,
  lastPlaced,
  noteElement,
  openCanvas,
  observeNodeMeasurements,
  probeFlow,
  requestFlow,
  viewportTransform,
} from './canvas.fixtures.js';
import { resetThreatRegister } from '../panel/threat-register-state.js';
import { DiagramCanvas } from './diagram-canvas.js';
import { followKeyboardMoves } from './keyboard-moves.js';
import { placementClickDistance } from './elements.js';
import { toggleSnap } from './snap.js';
import { currentTool, selectTool } from './tools.js';
import { currentLayout } from './layout.js';
import {
  actorElement,
  heldElements,
  mainDiagram,
  processElement,
} from '../store/store.fixtures.js';

const contextualEntry = (id: ContextualShortcutId): ShortcutEntry => {
  const entry = contextualShortcuts.find((candidate) => candidate.id === id);
  if (entry === undefined) {
    throw new Error(`${id} is no contextual shortcut`);
  }
  return entry;
};

const { t } = activeTranslator();

const spelled = ({
  label,
  shortcuts,
}: Pick<ShortcutEntry, 'label' | 'shortcuts'>): string =>
  `${shortcutLabelText(label, t)}: ${spellShortcuts(shortcuts, hostPlatform, t)}`;

const reader = (): HTMLElement =>
  screen.getByRole('group', { name: /^Reader, actor/u });

const readerInAnyLocale = (): HTMLElement =>
  screen.getByRole('group', { name: /^Reader, /u });

const readerMark = (): string | null | undefined =>
  readerInAnyLocale().querySelector(`.${canvasClassNames.badgeMark}`)
    ?.textContent;

const note = (): HTMLElement =>
  screen.getByRole('group', {
    name: /^The studio opens on this model\., note/u,
  });

const canvas = (): HTMLElement => {
  const surface = document.querySelector<HTMLElement>('.react-flow');
  assert(surface !== null);
  return surface;
};

const readerBox = () => {
  const { position, size } = laidOutNode(actorElement);
  return { position, size };
};

const probeFreeEnd = () =>
  currentLayout(modelStore.getState()).edges.find(
    (edge) => edge.id === probeFlow,
  )?.target;

const resizeControl = (from: string): HTMLElement =>
  screen.getByRole('button', { name: `Resize Reader from ${from}` });

const readerGlyphWidth = (): string | null | undefined =>
  reader().querySelector('svg')?.getAttribute('width');

const readerDrawing = () => [
  readerGlyphWidth(),
  reader().style.width,
  reader().style.height,
  reader().style.transform,
];

const touchResizeReader = (): void => {
  fireEvent(resizeControl('right'), touchEvent('touchstart', finger(1, 100)));
  fireEvent(resizeControl('right'), touchEvent('touchmove', finger(1, 160)));
};

const stillPressReader = (): void => {
  fireEvent(resizeControl('right'), mouseEvent('mousedown', 100));
  fireEvent(window, mouseEvent('mouseup', 100));
};

const cancelledTouchResizeReader = (): void => {
  touchResizeReader();
  fireEvent(resizeControl('right'), touchEvent('touchcancel', finger(1, 160)));
};

const press = {
  button: 0,
  clientX: 40,
  clientY: 40,
  isPrimary: true,
  pointerId: 1,
  pointerType: 'mouse',
};

const nodeDescriptionText = (): string | null | undefined =>
  document.querySelector('[id^="react-flow__node-desc"]')?.textContent;

const reconnect = (): HTMLElement =>
  screen.getByRole('region', { name: 'Reconnect flow', hidden: true });

const flowLiveMessage = (): string | null | undefined =>
  document.querySelector('[id^="react-flow__aria-live"]')?.textContent;

const writtenAsPositionAndSize = ({ x, y }: { x: number; y: number }) => ({
  x: String(x),
  y: String(y),
});

describe('DiagramCanvas', () => {
  beforeEach(() => {
    openCanvas();
  });

  afterEach(() => {
    act(() => {
      chooseLanguage('en-CA');
    });
    globalThis.localStorage.clear();
  });

  it('mounts one node per element, each named from the model', () => {
    render(<DiagramCanvas />);

    expect(screen.getAllByRole('group')).toHaveLength(
      currentLayout(modelStore.getState()).nodes.length,
    );
    expect(
      screen.getAllByRole('group', {
        name: 'Reader, actor, 1 open threat, highest severity: Medium',
      }),
    ).toHaveLength(1);
    expect(
      screen.getAllByRole('group', { name: 'Studio, process' }),
    ).toHaveLength(1);
  });

  it("letters the badges with render's marks for the active locale, and names the severity in words", () => {
    openCanvas([], {
      ...canvasModel,
      threats: canvasModel.threats.map((threat) => ({
        ...threat,
        severity: 'high' as const,
      })),
    });
    render(<DiagramCanvas />);

    for (const locale of locales) {
      act(() => {
        chooseLanguage(locale);
      });
      const terms = renderTerms(locale);

      expect(readerMark()).toBe(terms.marks.severity.high);
      expect(readerInAnyLocale().getAttribute('aria-label')).toContain(
        activeTranslator().t('tools.highest-severity', {
          severity: terms.severity('high'),
        }),
      );
    }
    expect(
      new Set(locales.map((locale) => renderTerms(locale).marks.severity.high))
        .size,
    ).toBeGreaterThan(1);
  });

  it('reaches every element by keyboard', () => {
    render(<DiagramCanvas />);

    expect(
      screen
        .getAllByRole('group')
        .map((group) => group.getAttribute('tabindex')),
    ).toEqual(currentLayout(modelStore.getState()).nodes.map(() => '0'));
  });

  it('draws the selection the store holds', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);

    expect(reader().classList.contains('selected')).toBe(true);
  });

  it("raises a selected trust boundary's badge into the viewport portal at the boundary's place, and keeps it in the boundary while unselected", () => {
    openCanvas(
      [],
      flaggedCanvasModel({
        'threat-path-disclosure': { elements: [boundaryElement] },
      }),
    );
    render(<DiagramCanvas />);
    const badge = `.${canvasClassNames.badge}`;
    const boundary = document.querySelector(`[data-id="${boundaryElement}"]`);
    const portal = document.querySelector('.react-flow__viewport-portal');

    expect(boundary?.querySelector(badge)).not.toBeNull();
    expect(portal?.querySelector(badge)).toBeNull();

    act(() => {
      dispatch(Action.Select({ elementIds: [boundaryElement] }));
    });
    const raised = portal?.querySelector<SVGElement>(
      `.${canvasInteractionClassNames.badgeLayer}`,
    );
    const { position } = laidOutNode(boundaryElement);

    expect(boundary?.querySelector(badge)).toBeNull();
    expect(raised?.querySelector(badge)).not.toBeNull();
    expect(raised?.style.left).toBe(`${String(position.x)}px`);
    expect(raised?.style.top).toBe(`${String(position.y)}px`);
  });

  it('selects the element that was clicked, through the store', () => {
    render(<DiagramCanvas />);

    fireEvent.click(reader());

    expect(modelStore.getState().selection).toEqual([actorElement]);
    expect(reader().classList.contains('selected')).toBe(true);
  });

  it('draws a selection the store moves to after it has mounted', () => {
    render(<DiagramCanvas />);

    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });

    expect(reader().classList.contains('selected')).toBe(true);
  });

  it('removes the selected element on the delete key, and says what went with it', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);

    fireEvent.keyDown(reader(), { key: 'Delete' });

    expect(heldElements()).toBe(5);
    expect(currentAnnouncement().message).not.toBe('');
  });

  it('removes the selected flow on the backspace key', () => {
    openCanvas([requestFlow]);
    render(<DiagramCanvas />);

    fireEvent.keyDown(screen.getByTestId('rf__wrapper'), { key: 'Backspace' });

    expect(heldElements()).toBe(5);
  });

  it.each([
    [
      'takes a shared element off this diagram alone on the delete key',
      {},
      ['payments'],
    ],
    [
      'removes a shared element from every diagram on Shift+Delete',
      { shiftKey: true },
      [],
    ],
  ] as const)('%s', (_, modifiers, left) => {
    const api = elementId('payments-api');
    modelStore.setState(
      {
        ...initialState(sharedModel),
        activeDiagram: diagramId('overview'),
        selection: [api],
      },
      true,
    );
    render(<DiagramCanvas />);

    fireEvent.keyDown(screen.getByTestId('rf__wrapper'), {
      key: 'Delete',
      ...modifiers,
    });

    expect(
      diagramsOf(modelStore.getState().present, api).map(({ id }) => id),
    ).toEqual(left);
  });

  it('draws a shared element as it draws one on a single diagram, its name alone saying where else it is', () => {
    const api = elementId('payments-api');
    modelStore.setState(
      { ...initialState(sharedModel), activeDiagram: diagramId('overview') },
      true,
    );
    render(<DiagramCanvas />);
    const placed = (): Element | null =>
      document.querySelector(`.react-flow__node[data-id="${api}"]`);
    const shared = placed()?.innerHTML;
    expect(placed()?.getAttribute('aria-label')).toMatch(
      /, also on Payments$/u,
    );

    act(() => {
      dispatch(
        Action.DeleteFromDiagram({
          diagramId: diagramId('payments'),
          elementIds: [api],
          decimals: 0,
        }),
      );
    });

    expect(placed()?.getAttribute('aria-label')).not.toMatch(/also on/u);
    expect(shared).toContain('<svg');
    expect(placed()?.innerHTML).toBe(shared);
  });

  it('leaves the model alone on the delete key while nothing is selected', () => {
    render(<DiagramCanvas />);

    fireEvent.keyDown(reader(), { key: 'Delete' });

    expect(heldElements()).toBe(6);
    expect(currentAnnouncement().message).toBe('');
  });

  it('draws the threat panel over itself while an element is selected', () => {
    render(<DiagramCanvas />);
    expect(screen.queryByRole('region', { name: 'Threats' })).toBeNull();

    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });

    expect(screen.getByRole('region', { name: 'Threats' })).toBeDefined();
    expect(
      screen
        .getByTestId('canvas-container')
        .contains(screen.getByTestId('threat-panel')),
    ).toBe(true);
  });

  it('opens the selected element name on Enter', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);

    fireEvent.keyDown(reader(), { key: 'Enter' });

    expect(modelStore.getState().inlineEditor).toEqual({
      kind: 'name',
      elementId: actorElement,
    });
    expect(screen.getByRole('textbox', { name: 'Name of Reader' })).toBe(
      document.activeElement,
    );
  });

  it('opens the selected Note prose on Enter', () => {
    openCanvas([noteElement]);
    render(<DiagramCanvas />);

    fireEvent.keyDown(note(), { key: 'Enter' });

    expect(modelStore.getState().inlineEditor).toEqual({
      kind: 'note',
      elementId: noteElement,
    });
    expect(screen.getByRole('textbox', { name: 'Note text' })).toBe(
      document.activeElement,
    );
  });

  it('leaves Enter to React Flow where the press is what selects the element', () => {
    render(<DiagramCanvas />);
    reader().focus();

    fireEvent.keyDown(reader(), { key: 'Enter' });

    expect(modelStore.getState().selection).toEqual([actorElement]);
    expect(document.activeElement).toBe(reader());
  });

  it('leaves Space to select without opening the text editor', () => {
    render(<DiagramCanvas />);
    reader().focus();

    fireEvent.keyDown(reader(), { key: ' ' });

    expect(modelStore.getState().selection).toEqual([actorElement]);
    expect(modelStore.getState().inlineEditor).toBeUndefined();

    fireEvent.keyDown(reader(), { key: ' ' });

    expect(modelStore.getState().inlineEditor).toBeUndefined();
  });

  it('reduces a group to the element clicked or activated with Enter', () => {
    openCanvas([actorElement, processElement]);
    render(<DiagramCanvas />);

    fireEvent.click(reader());
    expect(modelStore.getState().selection).toEqual([actorElement]);

    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement, processElement] }));
    });
    fireEvent.keyDown(reader(), { key: 'Enter' });
    expect(modelStore.getState().selection).toEqual([actorElement]);
  });

  it('toggles a focused element with Shift+Enter', () => {
    openCanvas([actorElement, processElement]);
    render(<DiagramCanvas />);

    fireEvent.keyDown(reader(), { key: 'Enter', shiftKey: true });
    expect(modelStore.getState().selection).toEqual([processElement]);

    fireEvent.keyDown(reader(), { key: 'Enter', shiftKey: true });
    expect(modelStore.getState().selection).toEqual([
      processElement,
      actorElement,
    ]);
  });

  it('settles a keyboard move through the transient edge path', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);

    fireEvent.keyDown(reader(), { key: 'ArrowRight' });

    expect(modelStore.getState().past).toHaveLength(1);
  });

  it('says where each Arrow and Shift+Arrow press put the element, in the figures Position and size shows', () => {
    openCanvas([actorElement]);
    dispatch(
      Action.MoveElement({
        diagramId: mainDiagram,
        elementId: actorElement,
        offset: { x: 28.5, y: 12.25 },
        decimals: undefined,
      }),
    );
    render(<DiagramCanvas />);

    for (const chord of [
      { key: 'ArrowRight' },
      { key: 'ArrowRight', shiftKey: true },
      { key: 'ArrowDown' },
      { key: 'ArrowUp', shiftKey: true },
      { key: 'ArrowLeft' },
    ]) {
      fireEvent.keyDown(reader(), chord);

      expect(flowLiveMessage()).toBe(
        t('canvas.node-moved', writtenAsPositionAndSize(readerBox().position)),
      );
    }
    expect(readerBox().position).toEqual({ x: 48.5, y: -2.7 });
  });

  it('says where Position and size places a group moved from an element off its corner', () => {
    openCanvas([actorElement, processElement]);
    render(<DiagramCanvas />);

    fireEvent.keyDown(screen.getByRole('group', { name: 'Studio, process' }), {
      key: 'ArrowDown',
    });

    expect(flowLiveMessage()).toBe(
      t('canvas.node-moved', writtenAsPositionAndSize({ x: 0, y: 5 })),
    );
  });

  it('says a move again where an undo between two moves puts the element in the same place', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);
    fireEvent.keyDown(reader(), { key: 'ArrowRight' });
    const first = flowLiveMessage();

    act(() => {
      dispatch(Action.Undo());
    });
    fireEvent.keyDown(reader(), { key: 'ArrowRight' });

    expect(flowLiveMessage()).not.toBe(first);
    expect(flowLiveMessage()?.trim()).toBe(first);
  });

  describe('an arrow key away from the selected elements', () => {
    const flow = (id = requestFlow): HTMLElement => {
      const drawn = document.createElement('div');
      drawn.className = 'react-flow__edge';
      drawn.dataset['id'] = id;
      canvas().append(drawn);
      return drawn;
    };

    it.each([
      ['the canvas', canvas],
      ['a selected flow', () => flow()],
    ])('moves them from %s, and says where', (_where, target) => {
      openCanvas([actorElement, requestFlow]);
      render(<DiagramCanvas />);
      const from = laidOutNode(actorElement).position;

      const focused = target();

      fireEvent.keyDown(focused, { key: 'ArrowRight' });
      fireEvent.keyDown(focused, { key: 'ArrowDown', shiftKey: true });

      expect(laidOutNode(actorElement).position).toEqual({
        x: from.x + 5,
        y: from.y + 20,
      });
      expect(modelStore.getState().past).toHaveLength(2);
      expect(flowLiveMessage()).toContain(String(from.y + 20));
    });

    it('leaves them where they are from a flow the selection leaves out', () => {
      openCanvas([actorElement]);
      render(<DiagramCanvas />);

      fireEvent.keyDown(flow(), { key: 'ArrowRight' });

      expect(modelStore.getState().past).toEqual([]);
    });

    it('moves them by the grid while snapping', () => {
      openCanvas([actorElement]);
      render(<DiagramCanvas />);
      act(toggleSnap);
      fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
      act(toggleSnap);

      expect(laidOutNode(actorElement).position.x % 25).toBe(0);
    });

    it('does nothing with no element selected, or a modifier held', () => {
      openCanvas([requestFlow]);
      render(<DiagramCanvas />);
      expect(fireEvent.keyDown(canvas(), { key: 'ArrowRight' })).toBe(true);
      act(() => {
        dispatch(Action.Select({ elementIds: [actorElement] }));
      });
      fireEvent.keyDown(canvas(), { key: 'ArrowRight', altKey: true });

      expect(modelStore.getState().past).toEqual([]);
    });
  });

  it('says nothing for an arrow key on a focused element the selection leaves out', () => {
    openCanvas([processElement]);
    render(<DiagramCanvas />);

    fireEvent.keyDown(reader(), { key: 'ArrowRight' });

    expect(flowLiveMessage()).toBe('');
  });

  it.each([
    ['off its axis, and says nothing', 'top', 'ArrowLeft', ''],
    [
      'that would narrow the element under its minimum size, and says the size is kept',
      'right',
      'ArrowLeft',
      t('canvas.size-kept'),
    ],
    [
      'that would shorten the element under its minimum size, and says the size is kept',
      'top',
      'ArrowDown',
      t('canvas.size-kept'),
    ],
  ] as const)(
    'moves and resizes nothing, and records no undo step, for an arrow key on a resize control %s',
    (_, from, key, said) => {
      openCanvas([actorElement]);
      dispatch(
        Action.ResizeElement({
          diagramId: mainDiagram,
          elementId: actorElement,
          offset: { x: 0, y: 0 },
          size: { width: minimumNodeExtent, height: minimumNodeExtent },
          decimals: undefined,
        }),
      );
      const stored = modelStore.getState();
      render(<DiagramCanvas />);
      const told = vi.fn<() => void>();
      const release = followKeyboardMoves(told);

      fireEvent.keyDown(resizeControl(from), { key });

      expect(modelStore.getState().present).toBe(stored.present);
      expect(modelStore.getState().past).toBe(stored.past);
      expect(flowLiveMessage()).toBe('');
      expect(currentAnnouncement().message).toBe(said);
      expect(told).not.toHaveBeenCalled();
      release();
    },
  );

  it.each([
    [
      'top',
      'ArrowUp',
      { position: { x: 0, y: -5 }, size: { width: 120, height: 65 } },
    ],
    [
      'right',
      'ArrowRight',
      { position: { x: 0, y: 0 }, size: { width: 125, height: 60 } },
    ],
    [
      'bottom',
      'ArrowDown',
      { position: { x: 0, y: 0 }, size: { width: 120, height: 65 } },
    ],
    [
      'left',
      'ArrowLeft',
      { position: { x: -5, y: 0 }, size: { width: 125, height: 60 } },
    ],
  ] as const)(
    'resizes from the %s by keyboard with the opposite side fixed',
    (from, key, expected) => {
      openCanvas([actorElement]);
      render(<DiagramCanvas />);

      fireEvent.keyDown(resizeControl(from), { key });

      expect(readerBox()).toEqual(expected);
      expect(modelStore.getState().past).toHaveLength(1);
    },
  );

  it('stores the position and size a keyboard resize leaves at one decimal', () => {
    openCanvas([actorElement]);
    dispatch(
      Action.ResizeElement({
        diagramId: mainDiagram,
        elementId: actorElement,
        offset: { x: 28.123456, y: 0 },
        size: { width: 120.123456, height: 60.98765 },
        decimals: undefined,
      }),
    );
    render(<DiagramCanvas />);

    fireEvent.keyDown(resizeControl('right'), { key: 'ArrowRight' });

    expect(readerBox()).toEqual({
      position: { x: 28.1, y: 0 },
      size: { width: 125.1, height: 61 },
    });
  });

  it('stores the position a pointer resize leaves at three decimals', async () => {
    openCanvas([actorElement]);
    dispatch(
      Action.MoveElement({
        diagramId: mainDiagram,
        elementId: actorElement,
        offset: { x: 28.123456, y: 0 },
        decimals: undefined,
      }),
    );
    render(<DiagramCanvas />);
    const control = resizeControl('left').parentElement ?? document.body;

    fireEvent(control, mouseEvent('mousedown', 100));
    fireEvent(window, mouseEvent('mousemove', 60));
    fireEvent(window, mouseEvent('mouseup', 60));
    await clickSuppressionLifted();

    const { x } = readerBox().position;
    expect(x).toBeLessThan(28);
    expect(decimalsOf(x)).toBe(3);
    expect(modelStore.getState().past).toHaveLength(2);
  });

  it.each([
    { named: 'a still press on a resize control', gesture: stillPressReader },
    {
      named: 'a touch resize that is cancelled',
      gesture: cancelledTouchResizeReader,
    },
  ])(
    'stores nothing for $named, so a position and size of more than three decimals stay as stored',
    ({ gesture }) => {
      openCanvas([actorElement]);
      dispatch(
        Action.ResizeElement({
          diagramId: mainDiagram,
          elementId: actorElement,
          offset: { x: 28.123456, y: 0 },
          size: { width: 120.123456, height: 60.98765 },
          decimals: undefined,
        }),
      );
      const stored = modelStore.getState();
      render(<DiagramCanvas />);

      gesture();

      expect(modelStore.getState().present).toBe(stored.present);
      expect(modelStore.getState().past).toBe(stored.past);
    },
  );

  it('tells the view of a resize by keyboard, so the view can follow the control', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);
    const told = vi.fn<() => void>();
    const release = followKeyboardMoves(told);

    fireEvent.keyDown(resizeControl('right'), { key: 'ArrowRight' });

    expect(told).toHaveBeenCalledOnce();
    release();
  });

  it('tells the view nothing of a resize by pointer that is stored, though a key is pressed during it', async () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);
    const told = vi.fn<() => void>();
    const release = followKeyboardMoves(told);
    const control = resizeControl('right').parentElement ?? document.body;
    const before = readerBox();

    fireEvent(control, mouseEvent('mousedown', 100));
    fireEvent(window, mouseEvent('mousemove', 160));
    fireEvent.keyDown(window, { key: 'Shift' });
    fireEvent(window, mouseEvent('mouseup', 160));
    await clickSuppressionLifted();

    expect(readerBox()).not.toEqual(before);
    expect(modelStore.getState().past).toHaveLength(1);
    expect(told).not.toHaveBeenCalled();
    release();
  });

  it("scales a trust boundary curve's points by keyboard with the opposite side fixed, as one undo step", () => {
    openCanvas([boundaryElement], curvedCanvasModel);
    render(<DiagramCanvas />);

    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Resize Perimeter from top' }),
      { key: 'ArrowUp', shiftKey: true },
    );

    const boundary = elementIn(modelStore.getState().present, boundaryElement);
    const points =
      boundary.kind === 'trust-boundary' && boundary.shape.kind === 'curve'
        ? boundary.shape.waypoints
        : [];
    expect(points.map((point) => point.x)).toEqual(
      boundaryCurve.map((point) => point.x),
    );
    expect(points.map((point) => point.y)).toEqual([80, -40, 80]);
    expect(modelStore.getState().past).toEqual([curvedCanvasModel]);
  });

  it('shrinks an actor of the default height from the top by key, and undo restores the full box', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);
    const before = readerBox();

    fireEvent.keyDown(resizeControl('top'), { key: 'ArrowDown' });

    expect(readerBox()).toEqual({
      position: { x: 0, y: 5 },
      size: { width: 120, height: 55 },
    });
    act(() => {
      dispatch(Action.Undo());
    });
    expect(readerBox()).toEqual(before);
  });

  it('puts back a touch resize whose element is deselected under it, with no undo step, and a still press after it records nothing', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);
    const settled = readerGlyphWidth();
    const told = vi.fn<() => void>();
    const release = followKeyboardMoves(told);

    touchResizeReader();
    expect(readerGlyphWidth()).not.toBe(settled);
    act(() => {
      dispatch(Action.Select({ elementIds: [] }));
    });

    expect(readerGlyphWidth()).toBe(settled);
    expect(told).not.toHaveBeenCalled();
    release();

    act(() => {
      dispatch(Action.Select({ elementIds: [actorElement] }));
    });
    stillPressReader();

    expect(readerGlyphWidth()).toBe(settled);
    expect(modelStore.getState().past).toHaveLength(0);
  });

  it('puts back a touch resize that is cancelled, with no undo step, and a still press after it records nothing', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);
    const settled = [readerGlyphWidth(), reader().style.width];
    const told = vi.fn<() => void>();
    const release = followKeyboardMoves(told);

    touchResizeReader();
    expect(reader().style.width).not.toBe(settled[1]);
    fireEvent(
      resizeControl('right'),
      touchEvent('touchcancel', finger(1, 160)),
    );

    expect([readerGlyphWidth(), reader().style.width]).toEqual(settled);
    expect(told).not.toHaveBeenCalled();
    release();

    stillPressReader();

    expect([readerGlyphWidth(), reader().style.width]).toEqual(settled);
    expect(modelStore.getState().past).toHaveLength(0);
  });

  describe('a mouse press held when the window loses focus', () => {
    let measurements: ReturnType<typeof observeNodeMeasurements>;

    const renderMeasuredCanvas = (): void => {
      render(<DiagramCanvas />);
      measurements.publish();
    };

    beforeEach(() => {
      vi.stubGlobal('MouseEvent', ViewKeepingMouseEvent);
      measurements = observeNodeMeasurements();
    });

    afterEach(() => {
      measurements.stop();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it.each([
      { tool: 'hand', button: 0, moved: true },
      { tool: 'temporary hand', button: 0, moved: true },
      { tool: 'middle button', button: 1, moved: true },
      { tool: 'hand', button: 0, moved: false },
      { tool: 'temporary hand', button: 0, moved: false },
      { tool: 'middle button', button: 1, moved: false },
    ])(
      'ends a $tool pan on blur with its current view (moved: $moved)',
      async ({ tool, button, moved }) => {
        render(
          <CommandSurfaceProvider surface={recordingSurface().surface}>
            <DiagramCanvas />
          </CommandSurfaceProvider>,
        );
        measurements.publish();
        if (tool === 'hand') {
          act(() => {
            selectTool('hand');
          });
        } else if (tool === 'temporary hand') {
          fireEvent.keyDown(document, { key: ' ' });
        }
        const pane = document.querySelector('.react-flow__pane');
        expect(pane).not.toBeNull();
        const stored = modelStore.getState();
        const before = viewportTransform();
        fireEvent(
          pane ?? document.body,
          new ViewKeepingMouseEvent('mousedown', {
            button,
            bubbles: true,
            cancelable: true,
            clientX: 100,
            clientY: 100,
            view: window,
          }),
        );
        if (moved) {
          fireEvent(window, mouseEvent('mousemove', 140));
        }
        const atBlur = viewportTransform();
        expect(atBlur.x - before.x).toBe(moved ? 40 : 0);
        fireEvent(window, new Event('blur'));
        expect(viewportTransform()).toEqual(atBlur);
        expect(currentTool().active).toBe(tool === 'hand' ? 'hand' : 'select');
        fireEvent(window, mouseEvent('mousemove', 160));
        fireEvent(window, mouseEvent('mousemove', 180));
        expect(viewportTransform()).toEqual(atBlur);
        fireEvent(window, mouseEvent('mouseup', 180));
        await clickSuppressionLifted();

        expect(viewportTransform()).toEqual(atBlur);
        expect(modelStore.getState().present).toBe(stored.present);
        expect(modelStore.getState().past).toBe(stored.past);
        expect(modelStore.getState().future).toBe(stored.future);
      },
    );

    it('preserves a fresh resize on another control when an old joined touch moves and releases', async () => {
      openCanvas([actorElement]);
      renderMeasuredCanvas();
      const stored = modelStore.getState();
      const announcement = currentAnnouncement();
      const drawnAt = readerDrawing();
      const oldControl = resizeControl('right');

      fireEvent(oldControl, mouseEvent('mousedown', 100));
      fireEvent(window, mouseEvent('mousemove', 140));
      fireEvent(oldControl, touchEvent('touchstart', finger(1, 140)));
      fireEvent(window, new Event('blur'));
      expect(readerDrawing()).toEqual(drawnAt);
      await clickSuppressionLifted();

      fireEvent(resizeControl('left'), mouseEvent('mousedown', 100));
      fireEvent(window, mouseEvent('mousemove', 60));
      const fresh = readerDrawing();
      expect(fresh).not.toEqual(drawnAt);
      fireEvent(oldControl, touchEvent('touchmove', finger(1, 180)));
      fireEvent(oldControl, touchEvent('touchend', finger(1, 180)));

      expect(readerDrawing()).toEqual(fresh);
      expect(modelStore.getState().present).toBe(stored.present);
      expect(modelStore.getState().past).toBe(stored.past);
      expect(currentAnnouncement()).toEqual(announcement);
      fireEvent(window, mouseEvent('mouseup', 60));
      await clickSuppressionLifted();

      expect(readerDrawing()).toEqual(fresh);
      expect(modelStore.getState().past).toHaveLength(1);
    });

    it.each(['right', 'left', 'top left corner'])(
      'cancels every input of a mouse resize from %s that touches join before blur',
      async (from) => {
        openCanvas([actorElement]);
        renderMeasuredCanvas();
        const stored = modelStore.getState();
        const announcement = currentAnnouncement();
        const before = readerBox();
        const drawnAt = readerDrawing();
        const oldControl = resizeControl(from);

        fireEvent(oldControl, mouseEvent('mousedown', 100));
        fireEvent(window, mouseEvent('mousemove', 140));
        expect(readerDrawing()).not.toEqual(drawnAt);
        fireEvent(oldControl, touchEvent('touchstart', finger(1, 140)));
        fireEvent(
          oldControl,
          touchEvent('touchstart', finger(2, 140), [
            finger(1, 140),
            finger(2, 140),
          ]),
        );
        fireEvent(window, new Event('blur'));

        expect(readerDrawing()).toEqual(drawnAt);
        fireEvent(
          oldControl,
          touchEvent('touchmove', finger(1, 180), [
            finger(1, 180),
            finger(2, 140),
          ]),
        );
        expect(readerDrawing()).toEqual(drawnAt);
        await clickSuppressionLifted();
        stillPressReader();

        expect(readerBox()).toEqual(before);
        expect(modelStore.getState().present).toBe(stored.present);
        expect(modelStore.getState().past).toBe(stored.past);
        expect(currentAnnouncement()).toEqual(announcement);

        fireEvent(resizeControl(from), mouseEvent('mousedown', 100));
        fireEvent(window, mouseEvent('mousemove', 60));
        const freshResize = readerDrawing();
        expect(freshResize).not.toEqual(drawnAt);
        fireEvent(
          oldControl,
          touchEvent('touchend', finger(1, 180), [finger(2, 140)]),
        );
        fireEvent(oldControl, touchEvent('touchmove', finger(2, 200)));
        fireEvent(oldControl, touchEvent('touchend', finger(2, 200)));

        expect(readerDrawing()).toEqual(freshResize);
        expect(modelStore.getState().present).toBe(stored.present);
        expect(modelStore.getState().past).toBe(stored.past);
        fireEvent(window, mouseEvent('mouseup', 60));
        await clickSuppressionLifted();

        expect(readerDrawing()).toEqual(freshResize);
        expect(readerBox()).not.toEqual(before);
        expect(modelStore.getState().past).toHaveLength(1);
      },
    );

    it.each(['right', 'left', 'top left corner'])(
      'cancels a resize from %s, restores its starting geometry and records no later move or click',
      async (from) => {
        openCanvas([actorElement]);
        renderMeasuredCanvas();
        const stored = modelStore.getState();
        const announcement = currentAnnouncement();
        const before = readerBox();
        const drawnAt = readerDrawing();

        fireEvent(resizeControl(from), mouseEvent('mousedown', 100));
        fireEvent(window, mouseEvent('mousemove', 140));
        expect(readerDrawing()).not.toEqual(drawnAt);

        fireEvent(window, new Event('blur'));
        expect(readerDrawing()).toEqual(drawnAt);
        fireEvent(window, mouseEvent('mousemove', 160));
        fireEvent(window, mouseEvent('mousemove', 180));
        expect(readerDrawing()).toEqual(drawnAt);
        fireEvent(window, mouseEvent('mouseup', 180));
        await clickSuppressionLifted();
        fireEvent.click(reader());
        stillPressReader();

        expect(readerDrawing()).toEqual(drawnAt);
        expect(readerBox()).toEqual(before);
        expect(modelStore.getState().present).toBe(stored.present);
        expect(modelStore.getState().past).toBe(stored.past);
        expect(currentAnnouncement()).toEqual(announcement);
      },
    );

    it('releases a resize press before it moves, so later pointer movement and a still press store nothing', async () => {
      openCanvas([actorElement]);
      renderMeasuredCanvas();
      const stored = modelStore.getState();
      const drawnAt = [readerGlyphWidth(), reader().style.width];

      fireEvent(resizeControl('right'), mouseEvent('mousedown', 100));
      fireEvent(window, new Event('blur'));
      fireEvent(window, mouseEvent('mousemove', 160));
      fireEvent(window, mouseEvent('mouseup', 160));
      await clickSuppressionLifted();
      stillPressReader();

      expect([readerGlyphWidth(), reader().style.width]).toEqual(drawnAt);
      expect(modelStore.getState().present).toBe(stored.present);
      expect(modelStore.getState().past).toBe(stored.past);
    });

    it('cancels a held mouse resize after deselection unmounts its control', async () => {
      openCanvas([actorElement]);
      renderMeasuredCanvas();
      const stored = modelStore.getState();
      const drawnAt = [readerGlyphWidth(), reader().style.width];

      fireEvent(resizeControl('right'), mouseEvent('mousedown', 100));
      fireEvent(window, mouseEvent('mousemove', 140));
      act(() => {
        dispatch(Action.Select({ elementIds: [] }));
      });
      fireEvent(window, new Event('blur'));
      fireEvent(window, mouseEvent('mousemove', 180));
      fireEvent(window, mouseEvent('mouseup', 180));
      await clickSuppressionLifted();

      expect([readerGlyphWidth(), reader().style.width]).toEqual(drawnAt);
      expect(modelStore.getState().present).toBe(stored.present);
      expect(modelStore.getState().past).toBe(stored.past);
    });

    it('is let go before the drag starts, so the element follows no later pointer move and the next release records nothing', async () => {
      renderMeasuredCanvas();
      const before = readerBox();
      const drawnAt = reader().style.transform;

      fireEvent(reader(), mouseEvent('mousedown', 100));
      fireEvent(window, new Event('blur'));
      fireEvent(window, mouseEvent('mousemove', 130));
      fireEvent(window, mouseEvent('mousemove', 160));
      const followed = reader().style.transform;
      fireEvent(window, mouseEvent('mouseup', 160));
      await clickSuppressionLifted();

      expect(followed).toBe(drawnAt);
      expect(readerBox()).toEqual(before);
      expect(modelStore.getState().past).toHaveLength(0);
    });
  });

  describe('a press that slips on an element without reaching the next grid line', () => {
    let measurements: ReturnType<typeof observeNodeMeasurements>;

    beforeEach(() => {
      vi.stubGlobal('MouseEvent', ViewKeepingMouseEvent);
      measurements = observeNodeMeasurements();
      toggleSnap();
    });

    afterEach(() => {
      toggleSnap();
      measurements.stop();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it.each([
      {
        press: 'Shift adds it',
        shift: true,
        before: [processElement],
        after: [processElement, actorElement],
      },
      {
        press: 'Shift takes it out',
        shift: true,
        before: [processElement, actorElement],
        after: [processElement],
      },
      {
        press: 'a plain press keeps the several selected',
        shift: false,
        before: [processElement, actorElement],
        after: [processElement, actorElement],
      },
    ])('selects once: $press', async ({ shift, before, after }) => {
      openCanvas(before);
      render(<DiagramCanvas />);
      measurements.publish();
      if (shift) {
        fireEvent.keyDown(document, { key: 'Shift', shiftKey: true });
      }

      fireEvent(reader(), mouseEvent('mousedown', 100));
      fireEvent(window, mouseEvent('mousemove', 104));
      fireEvent(reader(), mouseEvent('mouseup', 104));
      fireEvent.click(reader(), { clientX: 104, shiftKey: shift });
      await clickSuppressionLifted();

      expect(modelStore.getState().selection).toEqual(after);
      expect(modelStore.getState().past).toHaveLength(0);

      fireEvent.keyUp(document, { key: 'Shift' });
      fireEvent.click(reader());
      expect(modelStore.getState().selection).toEqual([actorElement]);
    });

    it('leaves a click no pointer made alone after a drag that moved the element', async () => {
      openCanvas([processElement]);
      render(<DiagramCanvas />);
      measurements.publish();

      fireEvent(reader(), mouseEvent('mousedown', 100));
      fireEvent(window, mouseEvent('mousemove', 200));
      fireEvent(window, mouseEvent('mousemove', 300));
      fireEvent(reader(), mouseEvent('mouseup', 300));
      await clickSuppressionLifted();
      expect(modelStore.getState().past).toHaveLength(1);
      act(() => {
        dispatch(Action.Select({ elementIds: [processElement] }));
      });

      fireEvent.click(reader());
      expect(modelStore.getState().selection).toEqual([actorElement]);
    });

    it('still names the element a double-click began on', () => {
      openCanvas();
      render(<DiagramCanvas />);
      measurements.publish();

      fireEvent(reader(), mouseEvent('mousedown', 100));
      fireEvent(window, mouseEvent('mousemove', 104));
      fireEvent(reader(), mouseEvent('mouseup', 104));
      fireEvent.click(reader(), { detail: 1 });
      fireEvent.click(reader(), { detail: 2 });

      expect(modelStore.getState().inlineEditor).toEqual({
        kind: 'name',
        elementId: actorElement,
      });
    });
  });

  it('clears a selected flow when the pointer lands on nothing', () => {
    openCanvas([requestFlow]);
    render(<DiagramCanvas />);
    const pane = document.querySelector('.react-flow__pane');
    expect(pane).not.toBeNull();

    fireEvent.pointerDown(pane ?? document.body, {
      button: 0,
      isPrimary: true,
      pointerId: 1,
    });
    fireEvent.pointerUp(pane ?? document.body, {
      button: 0,
      isPrimary: true,
      pointerId: 1,
    });

    expect(modelStore.getState().selection).toEqual([]);
  });

  describe('a press inside the bounds of the selection', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.clearAllTimers();
      vi.useRealTimers();
    });

    it('moves a selected boundary, the elements inside it and a free flow end from its interior, in one undo step', () => {
      const group = [boundaryElement, actorElement, processElement];
      openCanvas([...group, probeFlow]);
      render(<DiagramCanvas />);
      act(() => {
        vi.advanceTimersByTime(1);
      });
      const pane = document.querySelector('.react-flow__pane') ?? document.body;
      const before = group.map((id) => laidOutNode(id).position);
      const freeBefore = probeFreeEnd();
      const { x, y, zoom } = viewportTransform();
      const between = { clientX: x + 200 * zoom, clientY: y + 40 * zoom };
      const moved = {
        clientX: between.clientX + 30 * zoom,
        clientY: between.clientY + 10 * zoom,
      };

      fireEvent.pointerDown(pane, { ...press, ...between });
      fireEvent.pointerMove(pane, { ...press, ...moved });
      fireEvent.pointerUp(pane, { ...press, ...moved });

      expect(group.map((id) => laidOutNode(id).position)).toEqual(
        before.map((at) => ({ x: at.x + 30, y: at.y + 10 })),
      );
      expect(probeFreeEnd()).toEqual({
        x: (freeBefore?.x ?? 0) + 30,
        y: (freeBefore?.y ?? 0) + 10,
      });
      expect(modelStore.getState().past).toHaveLength(1);
      act(() => {
        dispatch(Action.Undo());
      });
      expect(group.map((id) => laidOutNode(id).position)).toEqual(before);
      expect(probeFreeEnd()).toEqual(freeBefore);
    });
  });

  describe('the trust boundary curve tool', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.clearAllTimers();
      vi.useRealTimers();
    });

    it('stores the points it is clicked through at three decimals', () => {
      render(<DiagramCanvas />);
      act(() => {
        vi.advanceTimersByTime(1);
        selectTool('boundary-curve');
      });
      const pane = document.querySelector('.react-flow__pane') ?? document.body;
      const clicks = [
        { clientX: 251.37, clientY: 101.73 },
        { clientX: 333.3, clientY: 207.7 },
      ];
      const view = viewportTransform();

      for (const click of clicks) {
        fireEvent.click(pane, { ...click, detail: 1 });
      }
      fireEvent.click(pane, { ...clicks[1], detail: 2 });

      expect(lastPlaced()).toMatchObject({
        shape: {
          waypoints: clicks.map(({ clientX, clientY }) => ({
            x: Number(((clientX - view.x) / view.zoom).toFixed(3)),
            y: Number(((clientY - view.y) / view.zoom).toFixed(3)),
          })),
        },
      });
    });
  });

  it('opens the name of a node in a field on the second click of a pair', () => {
    render(<DiagramCanvas />);

    fireEvent.click(reader(), { detail: 1 });
    fireEvent.click(reader(), { detail: 2 });

    expect(modelStore.getState().inlineEditor).toEqual({
      kind: 'name',
      elementId: actorElement,
    });
  });

  it('opens a Note prose field on the second click of a pair', () => {
    render(<DiagramCanvas />);

    fireEvent.click(note(), { detail: 1 });
    fireEvent.click(note(), { detail: 2 });

    expect(modelStore.getState().inlineEditor).toEqual({
      kind: 'note',
      elementId: noteElement,
    });
  });

  it('describes the canvas keys React Flow exposes with each item', () => {
    render(<DiagramCanvas />);

    const nodeDescription = document.querySelector(
      '[id^="react-flow__node-desc"]',
    );
    const flowDescription = document.querySelector(
      '[id^="react-flow__edge-desc"]',
    );

    for (const entry of [
      contextualEntry('select-canvas-item'),
      contextualEntry('open-element-menu'),
      commandById('shortcut-reference'),
    ]) {
      expect(nodeDescription?.textContent).toContain(spelled(entry));
      expect(flowDescription?.textContent).toContain(spelled(entry));
    }
  });

  it('rewords what React Flow and the resize controls say in a language chosen after it mounted', () => {
    openCanvas([actorElement]);
    render(<DiagramCanvas />);
    const english = nodeDescriptionText();

    act(() => {
      chooseLanguage('fr-CA');
    });
    const { t: french } = activeTranslator();
    fireEvent.keyDown(screen.getByRole('group', { name: /^Reader, /u }), {
      key: 'ArrowRight',
    });

    expect(nodeDescriptionText()).not.toBe(english);
    expect(nodeDescriptionText()).toContain(
      shortcutLabelText(contextualEntry('open-element-menu').label, french),
    );
    expect(
      screen.getByRole('button', {
        name: french('canvas.resize-top', { element: 'Reader' }),
      }),
    ).toBeDefined();
    expect(flowLiveMessage()).toBe(
      french(
        'canvas.node-moved',
        writtenAsPositionAndSize(readerBox().position),
      ),
    );
  });

  it('describes an element by role in a language chosen after it mounted, and a free end by none', () => {
    render(<DiagramCanvas />);
    const anchor = screen.getByTestId(
      `rf__node-${flowEndNodeId(probeFlow, 'target')}`,
    );

    for (const [locale, role] of [
      ['fr-CA', 'élément'],
      ['sv', 'element'],
    ] as const) {
      act(() => {
        chooseLanguage(locale);
      });

      expect(readerInAnyLocale().getAttribute('aria-roledescription')).toBe(
        role,
      );
      expect(anchor.hasAttribute('aria-roledescription')).toBe(false);
    }
  });

  it.each(locales)(
    'describes the canvas and each item in %s by the keys to go on with, and leaves the rest to the shortcut reference',
    (locale) => {
      act(() => {
        chooseLanguage(locale);
      });
      const { container } = render(<DiagramCanvas />);
      const say = inLocale(locale);
      const described = [
        ...container.querySelectorAll('[role="application"], [role="group"]'),
      ].flatMap((item) => {
        const id = item.getAttribute('aria-describedby');
        return id === null
          ? []
          : [document.getElementById(id)?.textContent ?? ''];
      });

      expect(described.length).toBeGreaterThan(1);
      for (const description of described) {
        expect(description).toContain(say('commands.label-shortcut-reference'));
        expect(description.length).toBeLessThan(200);
      }
    },
  );

  describe('a double-click over the panel', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('keeps the second press of a double-click out of the panel the first press opened, and edits the element', () => {
      render(<DiagramCanvas />);
      fireEvent.pointerDown(reader(), press);
      fireEvent.click(reader(), { detail: 1 });
      act(() => {
        dispatch(Action.Select({ elementIds: [actorElement] }));
      });
      const word = screen.getByRole('button', { name: 'Add threat' });

      fireEvent.pointerDown(word, press);
      fireEvent.click(word, { detail: 2 });

      expect(word.getAttribute('aria-expanded')).toBe('false');
      expect(modelStore.getState().inlineEditor).toEqual({
        kind: 'name',
        elementId: actorElement,
      });
    });

    it('lets a keyboard activation after a shielded press reach its button', () => {
      render(<DiagramCanvas />);
      fireEvent.pointerDown(reader(), press);
      act(() => {
        dispatch(Action.Select({ elementIds: [actorElement] }));
      });
      const word = screen.getByRole('button', { name: 'Add threat' });
      expect(fireEvent.pointerDown(word, press)).toBe(false);

      fireEvent.click(word, { detail: 0 });

      expect(word.getAttribute('aria-expanded')).toBe('true');
      expect(modelStore.getState().inlineEditor).toBeUndefined();
    });

    it('lets go of a shielded press the browser cancelled', () => {
      render(<DiagramCanvas />);
      fireEvent.pointerDown(reader(), press);
      act(() => {
        dispatch(Action.Select({ elementIds: [actorElement] }));
      });
      const word = screen.getByRole('button', { name: 'Add threat' });
      expect(fireEvent.pointerDown(word, press)).toBe(false);
      fireEvent.pointerCancel(word, press);

      fireEvent.click(word, { detail: 1 });

      expect(word.getAttribute('aria-expanded')).toBe('true');
      expect(modelStore.getState().inlineEditor).toBeUndefined();
    });

    it('arms nothing on a first press with another button', () => {
      render(<DiagramCanvas />);
      fireEvent.pointerDown(reader(), { ...press, button: 2 });
      act(() => {
        dispatch(Action.Select({ elementIds: [actorElement] }));
      });
      const word = screen.getByRole('button', { name: 'Add threat' });

      expect(fireEvent.pointerDown(word, press)).toBe(true);
      fireEvent.click(word, { detail: 1 });

      expect(word.getAttribute('aria-expanded')).toBe('true');
    });

    it('leaves a press on the panel that moved as far as a drag to the panel', () => {
      render(<DiagramCanvas />);
      fireEvent.pointerDown(reader(), press);
      act(() => {
        dispatch(Action.Select({ elementIds: [actorElement] }));
      });
      const word = screen.getByRole('button', { name: 'Add threat' });

      fireEvent.pointerDown(word, {
        ...press,
        clientX: press.clientX + placementClickDistance,
      });
      fireEvent.click(word, { detail: 1 });

      expect(word.getAttribute('aria-expanded')).toBe('true');
      expect(modelStore.getState().inlineEditor).toBeUndefined();
    });
  });

  it('leaves a click on a canvas control out of the rename gesture', () => {
    render(<DiagramCanvas />);

    fireEvent.click(reader(), { detail: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }), {
      detail: 2,
    });

    expect(modelStore.getState().inlineEditor).toBeUndefined();
  });

  it('holds the selection cards inert while the threat register covers them, and a card a command opens closes the register', () => {
    openCanvas([requestFlow]);
    resetThreatRegister();
    render(<DiagramCanvas />, { wrapper: ReactFlowProvider });
    expect(reconnect().closest('[inert]')).toBeNull();

    act(() => {
      runCommand(commandById('threat-register'), recordingSurface().surface);
    });
    expect(
      screen.getByRole('region', { name: 'Threat register' }),
    ).toBeDefined();
    expect(reconnect().closest('[inert]')).not.toBeNull();

    act(() => {
      runCommand(commandById('reconnect-source'), recordingSurface().surface);
    });

    expect(
      screen.queryByRole('region', { name: 'Threat register' }),
    ).toBeNull();
    expect(reconnect().closest('[inert]')).toBeNull();
    expect(
      screen.getByRole('region', { name: /Change flow source$/u }),
    ).toBeDefined();
  });
});
