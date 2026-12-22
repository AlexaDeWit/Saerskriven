import type { CanvasNode } from '@saerskriven/canvas';
import { act, fireEvent } from '@testing-library/react';
import type {
  DrawnModelInput,
  ElementId,
  Model,
  Point,
  ThreatStatus,
} from '@saerskriven/model';
import {
  assumptionId,
  drawnAt,
  drawnFixture,
  elementId,
} from '@saerskriven/model/fixtures';
import { initialState } from '../store/state.js';
import {
  actorElement,
  mainDiagram,
  processElement,
  sampleThreat,
} from '../store/store.fixtures.js';
import { modelStore } from '../store/store.js';
import { resetAnnouncements } from './announcements.js';
import { resetConnecting } from './connecting.js';
import { currentLayout } from './layout.js';
import { resetTools } from './tools.js';

/** The flow from the store fixture's actor to its process, which two threats name. */
export const requestFlow = elementId('flow-request');

/** The flow whose target belongs to no element. */
export const probeFlow = elementId('flow-probe');

/** The trust boundary drawn around the two, which no flow ends on. */
export const boundaryElement = elementId('boundary-perimeter');

/** The note beside them, which no flow ends on either. */
export const noteElement = elementId('text-note');

const document: DrawnModelInput = {
  metadata: {
    title: 'Canvas fixture',
    owner: 'Saerskriven',
    description: '',
    contributors: [],
  },
  diagrams: [
    {
      id: mainDiagram,
      title: 'Main',
      elements: [
        {
          kind: 'trust-boundary',
          id: boundaryElement,
          name: 'Perimeter',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          shape: {
            kind: 'box',
            position: { x: -20, y: -20 },
            size: { width: 460, height: 100 },
          },
        },
        {
          kind: 'actor',
          id: actorElement,
          name: 'Reader',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 0, y: 0 },
          size: { width: 120, height: 60 },
        },
        {
          kind: 'process',
          id: processElement,
          name: 'Studio',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 300, y: 0 },
          size: { width: 120, height: 60 },
        },
        {
          kind: 'text',
          id: noteElement,
          name: 'Note',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          text: 'The studio opens on this model.',
          position: { x: 0, y: 200 },
          size: { width: 200, height: 40 },
        },
        {
          kind: 'flow',
          id: requestFlow,
          name: 'Opens a model',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          source: { kind: 'attached', element: actorElement },
          target: { kind: 'attached', element: processElement },
          waypoints: [],
          bidirectional: false,
        },
        {
          kind: 'flow',
          id: probeFlow,
          name: 'Reads a file',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          source: { kind: 'attached', element: processElement },
          target: { kind: 'free', position: { x: 500, y: 200 } },
          waypoints: [],
          bidirectional: false,
        },
      ],
    },
  ],
  threats: [
    sampleThreat,
    {
      id: 'threat-path-disclosure',
      number: 2,
      title: 'A model is read from a path the studio should not reach',
      category: { methodology: 'STRIDE', category: 'information-disclosure' },
      severity: 'undecided',
      status: 'open',
      description: '',
      elements: [requestFlow],
      appliesToModel: false,
    },
    {
      id: 'threat-repudiation',
      number: 3,
      title: 'An edit is attributed to a reader who did not make it',
      category: { methodology: 'STRIDE', category: 'repudiation' },
      severity: 'undecided',
      status: 'open',
      description: '',
      elements: [requestFlow],
      appliesToModel: false,
    },
  ],
  lastIssuedThreatNumber: 3,
  mitigations: [],
  assumptions: [],
};

/** Two nodes, a boundary, a note, two flows, and three threats for mounted canvas specs. */
export const canvasModel: Model = drawnFixture(document);

/** The three points {@link curvedCanvasModel} draws its trust boundary through. */
export const boundaryCurve = [
  { x: -20, y: 80 },
  { x: 200, y: -20 },
  { x: 440, y: 80 },
] as const;

/** {@link canvasModel} with its trust boundary drawn as a curve through {@link boundaryCurve}. */
export const curvedCanvasModel: Model = drawnFixture({
  ...document,
  diagrams: document.diagrams.map((diagram) => ({
    ...diagram,
    elements: diagram.elements.map((element) =>
      element.kind === 'trust-boundary' && element.id === boundaryElement
        ? {
            ...element,
            shape: { kind: 'curve', waypoints: [...boundaryCurve] },
          }
        : element,
    ),
  })),
});

type ThreatRework = {
  readonly status?: ThreatStatus;
  readonly elements?: readonly string[];
  readonly invalidated?: boolean;
};

/** Changes threat flags by id and adds invalidated assumptions where requested. */
export const flaggedCanvasModel = (
  byThreat: Readonly<Record<string, ThreatRework>>,
): Model => {
  const threats = canvasModel.threats.map((threat) => {
    const rework = byThreat[threat.id] ?? {};
    return {
      ...threat,
      status: rework.status ?? threat.status,
      elements: rework.elements?.map(elementId) ?? threat.elements,
    };
  });
  return {
    ...canvasModel,
    threats,
    assumptions: threats
      .filter((threat) => byThreat[threat.id]?.invalidated === true)
      .map((threat) => ({
        id: assumptionId(`assumption-${threat.id}`),
        prose: '',
        status: 'invalidated' as const,
        threats: [threat.id],
        elements: [],
        appliesToModel: false,
      })),
  };
};

/** Resets the store, announcements, tools, and flow chooser between specs. */
export const openCanvas = (
  selection: readonly ElementId[] = [],
  model: Model = canvasModel,
): void => {
  modelStore.setState({ ...initialState(model), selection }, true);
  resetAnnouncements();
  resetTools();
  resetConnecting();
};

/** Fails the spec if the current layout has no node for the element. */
export const laidOutNode = (id: ElementId): CanvasNode => {
  const node = currentLayout(modelStore.getState()).nodes.find(
    (candidate) => candidate.id === id,
  );
  assert.isDefined(node, `the layout draws ${id}`);
  return node;
};

/** The element the store's first diagram holds last, which is the one a placement added. */
export const lastPlaced = () => drawnAt(modelStore.getState().present).at(-1);

/** Starts a primary pointer at a screen point with the supplied targets. */
export const primaryPointer = <
  Targets extends {
    readonly pointerId?: number;
    readonly currentTarget?: EventTarget;
    readonly target?: EventTarget;
  },
>(
  at: Point,
  targets: Targets,
) => ({
  button: 0,
  clientX: at.x,
  clientY: at.y,
  isPrimary: true,
  pointerId: 1,
  preventDefault: vi.fn<() => void>(),
  stopPropagation: vi.fn<() => void>(),
  ...targets,
});

/** Fires a primary pointer event of `type` at a screen point on `element`. */
export function pointerOn(
  element: Element,
  type: string,
  x: number,
  y: number,
): void {
  const event = new MouseEvent(type, {
    bubbles: true,
    clientX: x,
    clientY: y,
    button: 0,
  });
  Object.defineProperties(event, {
    isPrimary: { value: true },
    pointerId: { value: 1 },
  });
  fireEvent(element, event);
}

/** Waits for React Flow to release click suppression after a mouse gesture. */
export const clickSuppressionLifted = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

const isKeptZoom = (value: unknown): value is Point & { readonly k: number } =>
  typeof value === 'object' &&
  value !== null &&
  ['x', 'y', 'k'].every((key) => typeof Reflect.get(value, key) === 'number');

/**
 * Where React Flow has the canvas: the translation and zoom it gives the
 * viewport. jsdom writes a style as a browser does, to six significant digits
 * and without a second translation of zero, too coarse to aim a pointer by. So
 * the numbers are the ones d3-zoom keeps on the renderer, and the style is
 * held to agree with them.
 */
export function viewportTransform(): Point & { readonly zoom: number } {
  const transform =
    window.document.querySelector<HTMLElement>('.react-flow__viewport')?.style
      .transform ?? '';
  const [, x = '0', y = '0'] =
    /translate\((-?[\d.e-]+)px(?:,\s*(-?[\d.e-]+)px)?\)/u.exec(transform) ?? [];
  const zoom = /scale\(([^)]+)\)/u.exec(transform)?.[1] ?? '1';
  const kept: unknown = Reflect.get(
    window.document.querySelector('.react-flow__renderer') ?? {},
    '__zoom',
  );
  assert(isKeptZoom(kept), 'd3-zoom keeps a transform on the renderer');
  assert.deepEqual(
    [Number(x), Number(y), Number(zoom)],
    [kept.x, kept.y, kept.k].map((value) => Number(value.toPrecision(6))),
  );
  return { x: kept.x, y: kept.y, zoom: kept.k };
}

/** Drags in model units at the current zoom. A false `release` cancels the pointer. */
export function dragHandle(
  handle: HTMLElement,
  to: Point,
  release = true,
): void {
  const from = {
    x: Number.parseFloat(handle.style.left),
    y: Number.parseFloat(handle.style.top),
  };
  const { zoom } = viewportTransform();
  const at = { x: (to.x - from.x) * zoom, y: (to.y - from.y) * zoom };
  pointerOn(handle, 'pointerdown', 0, 0);
  pointerOn(handle, 'pointermove', at.x, at.y);
  pointerOn(handle, release ? 'pointerup' : 'pointercancel', at.x, at.y);
}

/** Leaves a handle's pointer drag active after moving 60 screen pixels down. */
export function hold(handle: HTMLElement): void {
  pointerOn(handle, 'pointerdown', 0, 0);
  pointerOn(handle, 'pointermove', 0, 60);
}

/** Records clipboard writes in memory, starting with `existing clipboard`. */
export const recordingClipboard = () => {
  let text = 'existing clipboard';
  const api = {
    writeText: vi.fn<(value: string) => Promise<void>>((value) => {
      text = value;
      return Promise.resolve();
    }),
    readText: vi.fn<() => Promise<string>>(() => Promise.resolve(text)),
  };
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: api,
  });
  return { ...api, text: () => text };
};

/** Supplies rounded CSS dimensions in jsdom and refreshes node measurements after style changes. */
export function observeNodeMeasurements() {
  vi.stubGlobal(
    'DOMMatrixReadOnly',
    class {
      readonly m22 = viewportTransform().zoom;
    },
  );
  for (const [offset, dimension] of [
    ['offsetWidth', 'width'],
    ['offsetHeight', 'height'],
  ] as const) {
    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      offset,
    );
    vi.spyOn(HTMLElement.prototype, offset, 'get').mockImplementation(function (
      this: HTMLElement,
    ): number {
      if (this.classList.contains('react-flow__node')) {
        return Math.round(Number.parseFloat(this.style[dimension]) || 0);
      }
      const original: unknown = descriptor?.get?.call(this);
      return typeof original === 'number' ? original : 0;
    });
  }
  const observers = new Set<MeasuredObserver>();
  class MeasuredObserver implements ResizeObserver {
    readonly targets = new Set<HTMLElement>();
    readonly callback: ResizeObserverCallback;
    readonly styleChanges = new MutationObserver(() => {
      act(() => {
        this.measure();
      });
    });

    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
      observers.add(this);
    }

    observe(target: Element): void {
      if (
        target instanceof HTMLElement &&
        target.classList.contains('react-flow__node')
      ) {
        this.targets.add(target);
        this.styleChanges.observe(target, {
          attributes: true,
          attributeFilter: ['style'],
        });
        this.measure();
      }
    }

    unobserve(target: Element): void {
      if (target instanceof HTMLElement) {
        this.targets.delete(target);
      }
    }

    disconnect(): void {
      this.styleChanges.disconnect();
      this.targets.clear();
      observers.delete(this);
    }

    measure(): void {
      if (this.targets.size === 0) {
        return;
      }
      this.callback(
        [...this.targets].map((target) => {
          const size = {
            inlineSize: target.offsetWidth,
            blockSize: target.offsetHeight,
          };
          return {
            target,
            contentRect: new DOMRect(0, 0, size.inlineSize, size.blockSize),
            borderBoxSize: [size],
            contentBoxSize: [size],
            devicePixelContentBoxSize: [size],
          };
        }),
        this,
      );
    }
  }
  vi.stubGlobal('ResizeObserver', MeasuredObserver);
  return {
    publish: (): void => {
      act(() => {
        for (const observer of observers) {
          observer.measure();
        }
      });
    },
    stop: (): void => {
      for (const observer of observers) {
        observer.disconnect();
      }
    },
  };
}
