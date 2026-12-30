import { boxOfPoints, gridSpacing, shiftedBy } from '@saerskriven/canvas';
import {
  diagramsOf,
  elementIdsIn,
  firstDrawings,
  type Diagram,
  type DiagramId,
  type DrawnElement,
  type DrawnFlow,
  type Element,
  type ElementId,
  type Flow,
  type Model,
  type Placement,
  type Point,
  type Size,
} from '@saerskriven/model';
import { keeps, notKeptSaid } from '../files/capabilities.js';
import { diagramTitle } from '../messages/diagram-title.js';
import { sentences } from '../messages/said.js';
import { Action } from '../store/actions.js';
import { activeDiagram } from '../store/selectors.js';
import type { State } from '../store/state.js';
import { changedModel, dispatch, modelStore } from '../store/store.js';
import { externalStore } from '../ui/external-store.js';
import { announce, announceDrawn } from './announcements.js';
import { focusCanvas, focusElement } from './edits.js';
import { commandDecimals } from './stored-decimals.js';

/** An element a picker offers, and every diagram that places it. */
export type ExistingEntry = {
  readonly element: Element;
  readonly diagrams: readonly Diagram[];
};

/**
 * What the picker under the card is open for: adding existing elements to
 * the diagram on screen, or choosing the element to merge into `into`.
 */
export type PickerMode =
  | { readonly kind: 'add' }
  | { readonly kind: 'merge'; readonly into: ElementId };

type Draft = {
  readonly element: ElementId;
  readonly from: DiagramId;
  readonly points: readonly Point[];
  readonly at: (offset: Point) => Placement;
};

const rowGap = 2 * gridSpacing;

const origin: Point = { x: 0, y: 0 };

let mode: PickerMode | undefined;

let opener: HTMLElement | SVGElement | undefined;

const pickerStore = externalStore(() => mode);

/**
 * Opens the picker over the diagram on screen, or moves focus into it where
 * it is already open. Where {@link offersExisting} says it would list nothing,
 * it opens nothing and says so.
 */
export function openAddExisting(): void {
  if (mode?.kind === 'add') {
    focusAddExisting();
    return;
  }
  const state = modelStore.getState();
  const diagram = activeDiagram(state);
  if (diagram === undefined) {
    return;
  }
  if (!keeps(state, 'shared-elements')) {
    announceDrawn(notKeptSaid(state, 'shared-elements'));
    return;
  }
  if (!offersExisting(state)) {
    announceDrawn((t) =>
      t('canvas.nothing-to-add', { diagram: diagramTitle(diagram.title, t) }),
    );
    return;
  }
  openPicker({ kind: 'add' });
}

/**
 * Opens the picker in `next`'s mode, or moves focus into it where it is
 * already open in that mode. A picker open in another mode switches to
 * `next` and keeps what held focus when it first opened.
 */
export function openPicker(next: PickerMode): void {
  if (samePickerMode(mode, next)) {
    focusAddExisting();
    return;
  }
  if (mode === undefined) {
    const focused = document.activeElement;
    opener =
      focused instanceof HTMLElement || focused instanceof SVGElement
        ? focused
        : undefined;
  }
  mode = next;
  pickerStore.notify();
}

/**
 * Puts the picker away with nothing changed, and hands focus back to what held
 * it when the picker opened, or to the canvas where that is gone.
 */
export function cancelAddExisting(): void {
  const back = opener;
  closeAddExisting();
  if (back?.isConnected === true) {
    back.focus();
  } else {
    focusCanvas();
  }
}

/** Puts the picker away. */
export function closeAddExisting(): void {
  if (mode === undefined) {
    return;
  }
  mode = undefined;
  opener = undefined;
  pickerStore.notify();
}

/** What the picker is open for, and undefined while it is closed. */
export function usePickerMode(): PickerMode | undefined {
  return pickerStore.use();
}

/** Focuses the open picker's list where it was left, or else its first control, and answers whether there was one. */
export function focusAddExisting(): boolean {
  const picker = document.querySelector('[data-add-existing]');
  const control =
    picker?.querySelector<HTMLElement>('[data-list-item]:checked') ??
    picker?.querySelector<HTMLElement>(
      '[data-list-item]:not([tabindex="-1"])',
    ) ??
    picker?.querySelector<HTMLElement>('input, button') ??
    null;
  control?.focus();
  return control !== null;
}

/**
 * Whether {@link existingEntries} lists anything for the diagram on screen,
 * and the open file's format keeps an element on several diagrams.
 */
export function offersExisting(
  state: Pick<State, 'present' | 'activeDiagram' | 'file'>,
): boolean {
  const diagram = activeDiagram(state);
  return (
    diagram !== undefined &&
    keeps(state, 'shared-elements') &&
    offered(state.present, diagram).length > 0
  );
}

/**
 * What `diagramId` can still be given, each with the diagrams that place it:
 * the elements it does not place, in the model's order, and after them the
 * flows it does not place whose two ends it does.
 */
export function existingEntries(
  model: Model,
  diagramId: DiagramId,
): readonly ExistingEntry[] {
  const diagram = model.diagrams.find(({ id }) => id === diagramId);
  return diagram === undefined ? [] : entriesOf(model, offered(model, diagram));
}

/** Each of `elements` as a picker entry, with the diagrams of `model` that place it. */
export function entriesOf(
  model: Model,
  elements: readonly Element[],
): ExistingEntry[] {
  return elements.map((element) => ({
    element,
    diagrams: diagramsOf(model, element.id),
  }));
}

/**
 * The flows that adding `picked` to `diagramId` can bring, in the model's
 * order: each one the diagram does not place, attached at both ends, whose
 * ends are both on the diagram once the picks are, one of them a pick. A flow
 * between two elements the diagram already places is none of them, since
 * {@link existingEntries} lists it to be picked by itself.
 */
export function connectingFlows(
  model: Model,
  diagramId: DiagramId,
  picked: readonly ElementId[],
): readonly ElementId[] {
  const diagram = model.diagrams.find(({ id }) => id === diagramId);
  if (diagram === undefined) {
    return [];
  }
  const placed = elementIdsIn(diagram);
  const arriving = new Set<string>(picked.filter((id) => !placed.has(id)));
  return flowsLeftOff(model, placed, arriving)
    .filter((flow) => attachedEnds(flow).some((end) => arriving.has(end)))
    .map(({ id }) => id);
}

/**
 * The placements that add `picked` to `diagramId` around `centre`, in the
 * model's order, leaving out what {@link existingEntries} does not list, the
 * flows after the rest and, `withFlows`, those of {@link connectingFlows} among
 * them. Each element takes the geometry of its first placement, without its
 * accent. The picks one diagram holds keep their layout there, the picks of
 * each diagram stand side by side, and the row is centred on `centre`. A flow
 * between two picks that keep their layout keeps its route in it, and any other
 * is drawn with no bends, as a new flow is.
 */
export function existingPlacements(
  model: Model,
  diagramId: DiagramId,
  picked: readonly ElementId[],
  centre: Point,
  withFlows: boolean,
): readonly Placement[] {
  const diagram = model.diagrams.find(({ id }) => id === diagramId);
  if (diagram === undefined) {
    return [];
  }
  const chosen = new Set<string>(picked);
  const listed = offered(model, diagram).filter(({ id }) => chosen.has(id));
  const drawings = new Map(
    firstDrawings(model).map((drawing) => [drawing.element.id, drawing]),
  );
  const drafts = listed.flatMap((element) => {
    const drawing = drawings.get(element.id);
    return drawing === undefined || drawing.drawn.kind === 'flow'
      ? []
      : [draftOf(drawing.diagram, drawing.drawn)];
  });
  const offsets = rowOffsets(drafts, centre);
  const flows = new Set<string>([
    ...listed.filter(({ kind }) => kind === 'flow').map(({ id }) => id),
    ...(withFlows ? connectingFlows(model, diagramId, picked) : []),
  ]);
  const from = new Map(drafts.map((draft) => [draft.element, draft.from]));
  return [
    ...drafts.map((draft) => draft.at(offsets.get(draft.from) ?? origin)),
    ...model.elements.flatMap((element) =>
      element.kind === 'flow' && flows.has(element.id)
        ? [routeKept(model, element, from, offsets)]
        : [],
    ),
  ];
}

/**
 * Adds `picked` to the diagram on screen around `centre`, and `withFlows` the
 * flows of {@link connectingFlows}, as one undo step stored at
 * `commandDecimals`, then selects what it added, focuses the first of it and
 * says how many elements and flows it added.
 */
export function addExisting(
  picked: readonly ElementId[],
  centre: Point,
  withFlows: boolean,
): boolean {
  const state = modelStore.getState();
  const diagram = activeDiagram(state);
  if (diagram === undefined) {
    return false;
  }
  const placements = existingPlacements(
    state.present,
    diagram.id,
    picked,
    centre,
    withFlows,
  );
  const added = placements.map(({ element }) => element);
  const [first] = added;
  if (
    first === undefined ||
    !changedModel(
      Action.PlaceElements({
        diagramId: diagram.id,
        placements,
        decimals: commandDecimals,
      }),
    )
  ) {
    return false;
  }
  dispatch(Action.Select({ elementIds: added }));
  focusElement(first);
  const flows = placements.filter((placement) => 'source' in placement).length;
  const elements = added.length - flows;
  announce((t) =>
    sentences(
      elements === 0
        ? ''
        : t('canvas.added-existing', {
            count: elements,
            diagram: diagramTitle(diagram.title, t),
          }),
      flows === 0 ? '' : t('canvas.flows-added', { count: flows }),
    ),
  );
  return true;
}

function samePickerMode(
  held: PickerMode | undefined,
  next: PickerMode,
): boolean {
  return (
    held?.kind === next.kind &&
    (held.kind === 'add' || (next.kind === 'merge' && held.into === next.into))
  );
}

function offered(model: Model, diagram: Diagram): readonly Element[] {
  const placed = elementIdsIn(diagram);
  return [
    ...model.elements.filter(
      ({ id, kind }) => kind !== 'flow' && !placed.has(id),
    ),
    ...flowsLeftOff(model, placed, new Set()),
  ];
}

function flowsLeftOff(
  model: Model,
  placed: ReadonlySet<string>,
  arriving: ReadonlySet<string>,
): readonly Flow[] {
  return model.elements.flatMap((element) => {
    if (element.kind !== 'flow' || placed.has(element.id)) {
      return [];
    }
    const ends = attachedEnds(element);
    return ends.length === 2 &&
      ends.every((end) => arriving.has(end) || placed.has(end))
      ? [element]
      : [];
  });
}

function attachedEnds({ source, target }: Flow): readonly ElementId[] {
  return [source, target].flatMap((end) =>
    end.kind === 'attached' ? [end.element] : [],
  );
}

function draftOf(
  from: Diagram,
  drawn: Exclude<DrawnElement, DrawnFlow>,
): Draft {
  const element = drawn.id;
  if (drawn.kind !== 'trust-boundary') {
    return {
      element,
      from: from.id,
      points: corners(drawn.position, drawn.size),
      at: (offset) => ({
        element,
        position: shiftedBy(drawn.position, offset),
        size: drawn.size,
      }),
    };
  }
  const { shape } = drawn;
  return shape.kind === 'curve'
    ? {
        element,
        from: from.id,
        points: shape.waypoints,
        at: (offset) => ({
          element,
          shape: {
            kind: 'curve',
            waypoints: shape.waypoints.map((point) => shiftedBy(point, offset)),
          },
        }),
      }
    : {
        element,
        from: from.id,
        points: corners(shape.position, shape.size),
        at: (offset) => ({
          element,
          shape: { ...shape, position: shiftedBy(shape.position, offset) },
        }),
      };
}

function routeKept(
  model: Model,
  flow: Flow,
  from: ReadonlyMap<ElementId, DiagramId>,
  offsets: ReadonlyMap<DiagramId, Point>,
): Placement {
  const [source, target] = attachedEnds(flow).map((end) => from.get(end));
  const drawn =
    source === undefined || source !== target
      ? undefined
      : model.diagrams
          .find(({ id }) => id === source)
          ?.placements.find(({ element }) => element === flow.id);
  if (source === undefined || drawn === undefined || !('source' in drawn)) {
    return { element: flow.id, waypoints: [], source: {}, target: {} };
  }
  const offset = offsets.get(source) ?? origin;
  return {
    element: flow.id,
    waypoints: drawn.waypoints.map((point) => shiftedBy(point, offset)),
    source: drawn.source,
    target: drawn.target,
  };
}

function rowOffsets(
  drafts: readonly Draft[],
  centre: Point,
): ReadonlyMap<DiagramId, Point> {
  const pointsOf = new Map<DiagramId, readonly Point[]>();
  for (const { from, points } of drafts) {
    pointsOf.set(from, [...(pointsOf.get(from) ?? []), ...points]);
  }
  const boxes = [...pointsOf].flatMap(([from, points]) => {
    const box = boxOfPoints(points);
    return box === undefined ? [] : [{ from, box }];
  });
  const width =
    boxes.reduce((total, { box }) => total + box.maxX - box.minX, 0) +
    rowGap * Math.max(boxes.length - 1, 0);
  const offsets = new Map<DiagramId, Point>();
  let left = centre.x - width / 2;
  for (const { from, box } of boxes) {
    offsets.set(from, {
      x: left - box.minX,
      y: centre.y - (box.minY + box.maxY) / 2,
    });
    left += box.maxX - box.minX + rowGap;
  }
  return offsets;
}

function corners(position: Point, size: Size): readonly Point[] {
  return [
    position,
    { x: position.x + size.width, y: position.y + size.height },
  ];
}
