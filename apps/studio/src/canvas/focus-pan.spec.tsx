import type { Box } from '@saerskriven/canvas';
import type { Point } from '@saerskriven/model';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { ReactFlow, useReactFlowStoreApi, type Viewport } from '@xyflow/react';
import { StrictMode, useEffect, useRef } from 'react';
import { viewportTransform } from './canvas.fixtures.js';
import {
  armsFocusPan,
  FocusPan,
  focusPanDuration,
  offsetIntoView,
  onKeyboardFocus,
  onKeyboardMove,
  ringMargin,
  viewPanner,
  type PannedView,
} from './focus-pan.js';
import { keyboardDraws, keyboardMoved } from './keyboard-moves.js';
import { actorElement, processElement } from '../store/store.fixtures.js';
import {
  KeyboardMoveMessage,
  type KeyboardMoveReport,
} from './move-message.js';
import { selectionRectangleSelector } from './selection-frame.js';

const box = (
  minX: number,
  minY: number,
  width: number,
  height: number,
): Box => ({
  minX,
  minY,
  maxX: minX + width,
  maxY: minY + height,
});

const window1280 = box(0, 0, 1280, 720);

const besideASidebar = box(240, 56, 1000, 600);

describe('offsetIntoView', () => {
  it('moves nothing for a ring inside the viewport, at its border included', () => {
    for (const ring of [
      box(400, 300, 160, 90),
      box(0, 0, 160, 90),
      box(1120, 630, 160, 90),
      box(2, 300, 160, 90),
      box(5, 300, 1275, 90),
    ]) {
      expect(offsetIntoView(ring, window1280)).toBeUndefined();
    }
  });

  it('brings a ring that crosses one side just inside that side, and leaves the other axis alone', () => {
    expect(offsetIntoView(box(-30, 300, 160, 90), window1280)).toEqual({
      x: 30 + ringMargin,
      y: 0,
    });
    expect(offsetIntoView(box(1200, 300, 160, 90), window1280)).toEqual({
      x: 1280 - ringMargin - 1360,
      y: 0,
    });
    expect(offsetIntoView(box(400, -200, 160, 90), window1280)).toEqual({
      x: 0,
      y: 200 + ringMargin,
    });
    expect(offsetIntoView(box(400, 700, 160, 90), window1280)).toEqual({
      x: 0,
      y: 720 - ringMargin - 790,
    });
  });

  it('brings a ring that is outside on two sides in on both', () => {
    expect(offsetIntoView(box(1300, 800, 160, 90), window1280)).toEqual({
      x: 1280 - ringMargin - 1460,
      y: 720 - ringMargin - 890,
    });
  });

  it('measures against the viewport where it is, not against the window', () => {
    expect(offsetIntoView(box(100, 100, 160, 90), besideASidebar)).toEqual({
      x: 240 + ringMargin - 100,
      y: 0,
    });
    expect(offsetIntoView(box(1100, 600, 160, 90), besideASidebar)).toEqual({
      x: 1240 - ringMargin - 1260,
      y: 656 - ringMargin - 690,
    });
    expect(
      offsetIntoView(box(300, 100, 160, 90), besideASidebar),
    ).toBeUndefined();
  });

  it('fills the viewport with a ring too long for it, its nearer end at the border, and rests once the ring spans it', () => {
    expect(offsetIntoView(box(300, 300, 1500, 90), window1280)).toEqual({
      x: ringMargin - 300,
      y: 0,
    });
    expect(offsetIntoView(box(-900, 300, 1500, 90), window1280)).toEqual({
      x: 1280 - ringMargin - 600,
      y: 0,
    });
    expect(offsetIntoView(box(1400, 300, 1500, 90), window1280)).toEqual({
      x: ringMargin - 1400,
      y: 0,
    });
    expect(
      offsetIntoView(box(-100, 300, 1500, 90), window1280),
    ).toBeUndefined();
    expect(
      offsetIntoView(box(-100, -100, 2000, 2000), window1280),
    ).toBeUndefined();
  });

  it('rests where it leaves a ring, so a second look moves nothing', () => {
    for (const ring of [
      box(-30, 300, 160, 90),
      box(1300, 800, 160, 90),
      box(300, 300, 1500, 90),
      box(1400, -900, 1500, 800),
    ]) {
      const { x, y } = offsetIntoView(ring, window1280) ?? { x: 0, y: 0 };
      const rested = box(
        ring.minX + x,
        ring.minY + y,
        ring.maxX - ring.minX,
        ring.maxY - ring.minY,
      );

      expect(offsetIntoView(rested, window1280)).toBeUndefined();
    }
  });
});

const opened: Viewport = { x: 183, y: 82, zoom: 1.4 };

const watchedView = () => {
  const at = { viewport: opened };
  const arrivals: (() => void)[] = [];
  const setViewport = vi.fn<PannedView['setViewport']>(
    () =>
      new Promise((resolve) => {
        arrivals.push(() => {
          resolve(true);
        });
      }),
  );
  return {
    at,
    setViewport,
    arrive: async (): Promise<void> => {
      at.viewport = setViewport.mock.lastCall?.[0] ?? at.viewport;
      for (const arrived of arrivals.splice(0)) {
        arrived();
      }
      await Promise.resolve();
    },
    pan: (instant = false) =>
      viewPanner(
        { getViewport: () => at.viewport, setViewport },
        () => instant,
      ),
  };
};

describe('viewPanner', () => {
  it('pans by the offset from where the view is, at the same zoom, over the pan duration', () => {
    const view = watchedView();

    view.pan()({ x: 0, y: -27 });

    expect(view.setViewport.mock.calls).toEqual([
      [
        { x: 183, y: 55, zoom: 1.4 },
        { duration: focusPanDuration, interpolate: 'linear' },
      ],
    ]);
  });

  it('moves at once where motion is reduced, and where the call asks for it', () => {
    const reduced = watchedView();
    const held = watchedView();

    reduced.pan(true)({ x: 0, y: -27 });
    held.pan()({ x: 0, y: -27 }, true);

    expect(reduced.setViewport.mock.lastCall?.[1]?.duration).toBe(0);
    expect(held.setViewport.mock.lastCall?.[1]?.duration).toBe(0);
  });

  it('asks nothing of the view where there is no offset', () => {
    const view = watchedView();

    view.pan()(undefined);

    expect(view.setViewport).not.toHaveBeenCalled();
  });

  it('measures an offset that arrives during a pan from where the view has got to', () => {
    const view = watchedView();
    const pan = view.pan();
    pan({ x: 0, y: -27 });
    view.at.viewport = { x: 183, y: 70, zoom: 1.4 };

    pan({ x: -26, y: 0 });

    expect(view.setViewport.mock.lastCall).toEqual([
      { x: 157, y: 70, zoom: 1.4 },
      { duration: focusPanDuration, interpolate: 'linear' },
    ]);
  });

  it('stops a pan on its way where the newest item needs none, once', () => {
    const view = watchedView();
    const pan = view.pan();
    pan({ x: 0, y: -27 });
    view.at.viewport = { x: 183, y: 70, zoom: 1.4 };

    pan(undefined);
    pan(undefined);

    expect(view.setViewport.mock.calls.slice(1)).toEqual([[view.at.viewport]]);
  });

  it('asks nothing more of a view that has arrived, or that the person has moved since', async () => {
    const view = watchedView();
    const pan = view.pan();
    pan({ x: 0, y: -27 });
    await view.arrive();

    pan(undefined);
    expect(view.setViewport).toHaveBeenCalledOnce();

    pan({ x: 0, y: -27 });
    await view.arrive();
    view.at.viewport = { x: 0, y: 0, zoom: 0.5 };
    pan(undefined);
    expect(view.setViewport).toHaveBeenCalledTimes(2);
  });
});

const ringed = new WeakSet<Element>();

const ringable = (element: Element): void => {
  const matches = element.matches.bind(element);
  vi.spyOn(element, 'matches').mockImplementation((selector) =>
    selector === ':focus-visible' ? ringed.has(element) : matches(selector),
  );
};

const drawn = (
  tag: string,
  className: string,
  within: Element,
): HTMLElement => {
  const element = document.createElement(tag);
  element.className = className;
  element.tabIndex = 0;
  within.append(element);
  ringable(element);
  return element;
};

const focusByKeyboard = (element: HTMLElement): void => {
  ringed.add(element);
  element.focus();
};

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });

const press = (key: string, modifiers: KeyboardEventInit = {}): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, ...modifiers }));
};

const arms = (key: string, modifiers: KeyboardEventInit = {}): boolean =>
  armsFocusPan(new KeyboardEvent('keydown', { key, ...modifiers }));

describe('armsFocusPan', () => {
  it('takes Tab, with Shift or Alt or neither, and no other key or chord', () => {
    expect(arms('Tab')).toBe(true);
    expect(arms('Tab', { shiftKey: true })).toBe(true);
    expect(arms('Tab', { altKey: true })).toBe(true);
    expect(arms('Tab', { ctrlKey: true })).toBe(false);
    expect(arms('Tab', { metaKey: true })).toBe(false);
    expect(arms('Enter')).toBe(false);
    expect(arms('ArrowRight')).toBe(false);
    expect(arms('a')).toBe(false);
  });
});

describe('onKeyboardFocus', () => {
  const landed = vi.fn<(target: Element) => void>();
  let surface: HTMLElement;
  let stop: () => void;

  beforeEach(() => {
    landed.mockClear();
    surface = document.createElement('div');
    document.body.replaceChildren(surface);
    stop = onKeyboardFocus(surface, landed);
  });

  afterEach(() => {
    stop();
  });

  it('answers focus that shows its ring on an element, a flow and a resize control once Tab is pressed', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    const flow = drawn('div', 'react-flow__edge', surface);
    const control = drawn(
      'button',
      '',
      drawn('div', 'react-flow__resize-control', node),
    );
    press('Tab');

    for (const item of [node, flow, control]) {
      focusByKeyboard(item);
      await nextFrame();
    }

    expect(landed.mock.calls).toEqual([[node], [flow], [control]]);
  });

  it('answers focus on a bend, a flow end and a curve point handle alike', async () => {
    const handles = [
      'data-bend-index',
      'data-flow-end',
      'data-curve-point',
    ].map((mark) => {
      const handle = drawn('button', '', surface);
      handle.setAttribute(mark, '0');
      return handle;
    });
    press('Tab');

    for (const handle of handles) {
      focusByKeyboard(handle);
      await nextFrame();
    }

    expect(landed.mock.calls).toEqual(handles.map((handle) => [handle]));
  });

  it('passes over a ringed focus until Tab is pressed, whatever other key was', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    const other = drawn('div', 'react-flow__node', surface);

    focusByKeyboard(node);
    await nextFrame();
    press('Enter');
    press('a');
    focusByKeyboard(other);
    await nextFrame();
    expect(landed).not.toHaveBeenCalled();

    press('Tab', { shiftKey: true });
    focusByKeyboard(node);
    await nextFrame();
    expect(landed.mock.calls).toEqual([[node]]);
  });

  it('passes over a script focus that a pointer press came before, and answers again after Tab', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    const other = drawn('div', 'react-flow__node', surface);
    press('Tab');

    node.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    focusByKeyboard(node);
    await nextFrame();
    expect(landed).not.toHaveBeenCalled();

    press('Tab');
    focusByKeyboard(other);
    await nextFrame();
    expect(landed.mock.calls).toEqual([[other]]);
  });

  it('answers a focus return after another key while Tab is still in charge', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    press('Tab');

    press('Escape');
    focusByKeyboard(node);
    await nextFrame();

    expect(landed.mock.calls).toEqual([[node]]);
  });

  it('waits a frame, and answers only the item focus rests on by then', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    const other = drawn('div', 'react-flow__node', surface);
    press('Tab');

    focusByKeyboard(node);
    expect(landed).not.toHaveBeenCalled();
    focusByKeyboard(other);
    await nextFrame();

    expect(landed.mock.calls).toEqual([[other]]);
  });

  it('passes over focus that shows no ring, as a browser leaves a pointer focus', async () => {
    press('Tab');

    drawn('div', 'react-flow__node', surface).focus();
    await nextFrame();

    expect(landed).not.toHaveBeenCalled();
  });

  it('passes over a field inside an element', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    press('Tab');

    focusByKeyboard(drawn('input', '', node));
    await nextFrame();

    expect(landed).not.toHaveBeenCalled();
  });

  it('passes over the frame of a box selection, which is no tab stop', async () => {
    press('Tab');

    focusByKeyboard(drawn('div', 'react-flow__nodesselection-rect', surface));
    await nextFrame();

    expect(landed).not.toHaveBeenCalled();
  });

  it('answers Tab back onto the item the window blurred on, where focus left the canvas in between', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    press('Tab');
    focusByKeyboard(node);
    await nextFrame();
    landed.mockClear();

    window.dispatchEvent(new Event('blur'));
    node.blur();
    press('Tab');
    node.focus();
    await nextFrame();

    expect(landed.mock.calls).toEqual([[node]]);
  });

  it('takes focus handed back after the window lost it as no move', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    const other = drawn('div', 'react-flow__node', surface);
    press('Tab');
    focusByKeyboard(node);
    await nextFrame();
    landed.mockClear();

    window.dispatchEvent(new Event('blur'));
    node.blur();
    node.focus();
    await nextFrame();
    expect(landed).not.toHaveBeenCalled();

    other.focus();
    node.focus();
    await nextFrame();
    expect(landed.mock.calls).toEqual([[node]]);
  });

  it('answers the flow a key press draws as it takes focus, once, with no Tab before it', async () => {
    const flow = drawn('div', 'react-flow__edge', surface);
    flow.setAttribute('data-id', actorElement);
    const other = drawn('div', 'react-flow__node', surface);
    other.setAttribute('data-id', processElement);
    keyboardDraws(actorElement);

    other.focus();
    await nextFrame();
    expect(landed).not.toHaveBeenCalled();
    flow.focus();
    await nextFrame();
    expect(landed.mock.calls).toEqual([[flow]]);

    other.focus();
    flow.focus();
    await nextFrame();
    expect(landed).toHaveBeenCalledOnce();
  });

  it('passes over the flow a key press draws where a pointer press comes before its focus, or after it listens no more', async () => {
    const flow = drawn('div', 'react-flow__edge', surface);
    flow.setAttribute('data-id', actorElement);
    keyboardDraws(actorElement);
    surface.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    flow.focus();
    await nextFrame();
    expect(landed).not.toHaveBeenCalled();

    flow.blur();
    keyboardDraws(actorElement);
    stop();
    flow.focus();
    await nextFrame();
    expect(landed).not.toHaveBeenCalled();
  });

  it('stops listening when asked, a focus still waiting for its frame included', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    press('Tab');
    focusByKeyboard(node);
    stop();
    await nextFrame();

    press('Tab');
    focusByKeyboard(drawn('div', 'react-flow__node', surface));
    await nextFrame();

    expect(landed).not.toHaveBeenCalled();
  });
});

describe('onKeyboardMove', () => {
  const moved = vi.fn<(target: Element, held: boolean) => void>();
  let surface: HTMLElement;
  let stop: () => void;

  const bendHandle = (index: number): HTMLElement => {
    const handle = drawn('button', '', surface);
    handle.setAttribute('data-bend-index', String(index));
    return handle;
  };

  beforeEach(() => {
    moved.mockClear();
    surface = document.createElement('div');
    document.body.replaceChildren(surface);
    stop = onKeyboardMove(surface, moved);
  });

  afterEach(() => {
    stop();
  });

  it('answers what holds focus for a move it is told of, and nothing where focus is on no canvas item or outside the surface', async () => {
    const node = drawn('div', 'react-flow__node', surface);
    const toolbar = drawn('fieldset', '', surface);
    const outside = drawn('div', 'react-flow__node', document.body);

    for (const focused of [node, toolbar, outside]) {
      focused.focus();
      keyboardMoved();
      await nextFrame();
    }

    expect(moved.mock.calls).toEqual([[node, false]]);
  });

  it('answers the bend being placed, by its place among the bends, while the route toolbar holds focus', async () => {
    const toolbar = drawn('fieldset', '', surface);
    const bends = [bendHandle(0), bendHandle(1)];
    toolbar.focus();

    keyboardMoved({ placedBend: 1 });
    await nextFrame();

    expect(moved.mock.calls).toEqual([[bends[1], false]]);
  });

  it('says the key is held for a move told of after a repeat of it, and not after a single press', async () => {
    const toolbar = drawn('fieldset', '', surface);
    const bend = bendHandle(0);
    toolbar.focus();

    for (const repeat of [false, true, false]) {
      press('ArrowUp', { repeat });
      keyboardMoved({ placedBend: 0 });
      await nextFrame();
    }

    expect(moved.mock.calls).toEqual([
      [bend, false],
      [bend, true],
      [bend, false],
    ]);
  });

  it.each(['pointerdown', 'pointerup', 'pointercancel'])(
    'answers a move it is told of after a %s on the window, since its caller is what knows a key press made it',
    async (heard) => {
      const node = drawn('div', 'react-flow__node', surface);
      node.focus();

      window.dispatchEvent(new Event(heard));
      keyboardMoved();
      await nextFrame();

      expect(moved.mock.calls).toEqual([[node, false]]);
    },
  );
});

const drawnAt = (element: Element | null, at: Box): void => {
  if (element !== null) {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(at.minX, at.minY, at.maxX - at.minX, at.maxY - at.minY),
    );
  }
};

const viewOf = (): Point => {
  const { x, y } = viewportTransform();
  return { x, y };
};

const nodes = [
  { id: 'store', position: { x: 0, y: 0 }, data: {}, selected: true },
  { id: 'note', position: { x: 300, y: 0 }, data: {} },
];

type Staging = {
  readonly zoom?: number;
  readonly covered?: boolean;
  readonly boxSelected?: boolean;
};

function BoxSelection() {
  const { optionsStore } = useReactFlowStoreApi();
  useEffect(() => {
    optionsStore.setState({ nodesSelectionActive: true });
  }, [optionsStore]);
  return null;
}

function Canvas({
  panning,
  zoom = 1,
  covered = false,
  boxSelected = false,
}: Staging & { readonly panning: boolean }) {
  const report = useRef<KeyboardMoveReport>(null);
  return (
    <StrictMode>
      <ReactFlow
        defaultViewport={{ x: 0, y: 0, zoom }}
        edges={[]}
        height={720}
        nodes={nodes}
        onKeyDown={(event) => {
          report.current?.(event, false);
        }}
        width={1280}
      >
        <KeyboardMoveMessage ref={report} />
        {boxSelected ? <BoxSelection /> : null}
        {panning ? <FocusPan /> : null}
      </ReactFlow>
      {covered ? <section data-pane="" data-testid="pane" /> : null}
    </StrictMode>
  );
}

const mounted = async (
  viewport: Box,
  at: Box,
  {
    reducedMotion = true,
    ...staging
  }: Staging & { reducedMotion?: boolean } = {},
) => {
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
  const { container, rerender } = render(
    <Canvas panning={false} {...staging} />,
  );
  const [store, note] = await waitFor(() => {
    const found = [
      ...container.querySelectorAll<HTMLElement>('.react-flow__node'),
    ];
    expect(found).toHaveLength(2);
    return found;
  });
  rerender(<Canvas panning {...staging} />);
  for (const node of [store, note]) {
    if (node !== undefined) {
      node.style.outlineStyle = 'solid';
      node.style.outlineWidth = '2px';
      node.style.outlineOffset = '2px';
      ringable(node);
    }
  }
  drawnAt(container.querySelector('.react-flow'), viewport);
  drawnAt(store ?? null, at);
  drawnAt(container.querySelector('[data-testid="pane"]'), viewport);
  return {
    surface: container.querySelector('.react-flow') ?? document.body,
    store: store ?? document.body,
    note: note ?? document.body,
    frame: () =>
      waitFor(() => {
        const found = container.querySelector<HTMLElement>(
          selectionRectangleSelector,
        );
        assert.isNotNull(found);
        found.style.outlineStyle = 'none';
        return found;
      }),
    view: viewOf,
    stopPanning: () => {
      rerender(<Canvas panning={false} {...staging} />);
    },
  };
};

const tabOnto = async (node: HTMLElement): Promise<void> => {
  press('Tab');
  focusByKeyboard(node);
  await nextFrame();
};

const arrowOn = async (node: HTMLElement, init = {}): Promise<void> => {
  await act(async () => {
    fireEvent.keyDown(node, { key: 'ArrowRight', ...init });
    await nextFrame();
  });
};

describe('FocusPan', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('brings an item Tab lands on outside the viewport just inside it, once, mounted where its effect runs twice, and at once where motion is reduced', async () => {
    const canvas = await mounted(window1280, box(1250, 300, 100, 50));
    const rested = { x: 1280 - ringMargin - (1350 + 4), y: 0 };

    await tabOnto(canvas.store);
    expect(canvas.view()).toEqual(rested);
    await nextFrame();

    expect(canvas.view()).toEqual(rested);
  });

  it('leaves the view alone for an item inside the viewport, a pane lying over the whole of it', async () => {
    const canvas = await mounted(window1280, box(1000, 300, 100, 50), {
      covered: true,
    });

    await tabOnto(canvas.store);

    expect(canvas.view()).toEqual({ x: 0, y: 0 });
  });

  it('measures the ring at the zoom it is drawn at, against a viewport away from the window origin', async () => {
    const canvas = await mounted(besideASidebar, box(150, 100, 100, 50), {
      zoom: 2,
    });

    await tabOnto(canvas.store);

    expect(canvas.view()).toEqual({
      x: 240 + ringMargin - (150 - 2 * 4),
      y: 0,
    });
  });

  it('scales the reach of the ring by how large the item is drawn, where that is not the zoom', async () => {
    const canvas = await mounted(window1280, box(1250, 300, 100, 50));
    Object.defineProperty(canvas.store, 'offsetWidth', { value: 50 });

    await tabOnto(canvas.store);

    expect(canvas.view()).toEqual({
      x: 1280 - ringMargin - (1350 + 2 * 4),
      y: 0,
    });
  });

  it('takes an item that draws no outline at its own box', async () => {
    const canvas = await mounted(window1280, box(1250, 300, 100, 50));
    canvas.store.style.outlineStyle = 'none';

    await tabOnto(canvas.store);

    expect(canvas.view()).toEqual({ x: 1280 - ringMargin - 1350, y: 0 });
  });

  it('follows an arrow-key move that carries the focused element out of the viewport, with no Tab before it', async () => {
    const canvas = await mounted(window1280, box(1250, 690, 100, 50));
    canvas.store.focus();

    await arrowOn(canvas.store);

    expect(canvas.view()).toEqual({
      x: 1280 - ringMargin - (1350 + 4),
      y: 720 - ringMargin - (740 + 4),
    });
  });

  it('follows the frame of a box selection that an arrow key moves out of the viewport, the whole group in its box', async () => {
    const canvas = await mounted(window1280, box(100, 100, 100, 50), {
      boxSelected: true,
    });
    const frame = await canvas.frame();
    drawnAt(frame, box(1100, 680, 300, 200));
    frame.focus();

    await arrowOn(frame);

    expect(canvas.view()).toEqual({
      x: 1280 - ringMargin - 1400,
      y: 720 - ringMargin - 880,
    });
  });

  it('follows what holds focus where it is told a key press moved or resized it', async () => {
    const canvas = await mounted(window1280, box(1250, 300, 100, 50));
    canvas.store.focus();

    press('ArrowRight');
    keyboardMoved();
    await nextFrame();

    expect(canvas.view()).toEqual({
      x: 1280 - ringMargin - (1350 + 4),
      y: 0,
    });
  });

  it('follows the bend being placed where it is told of one, measured at its own box while the route toolbar holds focus', async () => {
    const canvas = await mounted(window1280, box(100, 100, 100, 50));
    const toolbar = drawn('fieldset', '', canvas.surface);
    const placed = drawn('button', '', canvas.surface);
    placed.setAttribute('data-bend-index', '1');
    placed.style.outlineStyle = 'none';
    drawnAt(placed, box(600, -40, 28, 28));
    toolbar.focus();

    press('ArrowUp');
    keyboardMoved({ placedBend: 1 });
    await nextFrame();

    expect(canvas.view()).toEqual({ x: 0, y: 40 + ringMargin });
    expect(document.activeElement).toBe(toolbar);
  });

  it('leaves the view alone for an arrow-key move that ends inside the viewport', async () => {
    const canvas = await mounted(window1280, box(1000, 300, 100, 50));
    canvas.store.focus();

    await arrowOn(canvas.store);

    expect(canvas.view()).toEqual({ x: 0, y: 0 });
  });

  it('leaves the view alone for a moved element that already spans the viewport', async () => {
    const canvas = await mounted(window1280, box(-100, -100, 2000, 2000));
    canvas.store.focus();

    await arrowOn(canvas.store);

    expect(canvas.view()).toEqual({ x: 0, y: 0 });
  });

  it('leaves the view alone for an arrow key that moves nothing, on an element the selection leaves out', async () => {
    const canvas = await mounted(window1280, box(1250, 300, 100, 50));
    drawnAt(canvas.note, box(1250, 300, 100, 50));
    canvas.note.focus();

    await arrowOn(canvas.note);

    expect(canvas.view()).toEqual({ x: 0, y: 0 });
  });

  it('keeps up at once with an arrow key held down, where motion is not reduced', async () => {
    const canvas = await mounted(window1280, box(1250, 300, 100, 50), {
      reducedMotion: false,
    });
    canvas.store.focus();

    await arrowOn(canvas.store, { repeat: true });

    expect(canvas.view()).toEqual({
      x: 1280 - ringMargin - (1350 + 4),
      y: 0,
    });
  });

  it('stops following once it is unmounted, a move still waiting for its frame included', async () => {
    const canvas = await mounted(window1280, box(1250, 300, 100, 50));
    canvas.store.focus();

    fireEvent.keyDown(canvas.store, { key: 'ArrowRight' });
    canvas.stopPanning();
    await nextFrame();
    await arrowOn(canvas.store);

    expect(canvas.view()).toEqual({ x: 0, y: 0 });
  });
});
