import {
  addDiagram,
  diagramsOf,
  placeElement,
  setBoundaryShape,
  setFlowWaypoints,
  unplaceElement,
  type ElementId,
  type Model,
  type Placement,
} from '@saerskriven/model';
import {
  diagramId,
  drawnAt,
  elementId,
  sharedModel,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import { mainDiagram, sampleModel } from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  addExisting,
  connectingFlows,
  existingEntries,
  existingPlacements,
  offersExisting,
  openAddExisting,
} from './add-existing.js';
import { currentAnnouncement, resetAnnouncements } from './announcements.js';

const overview = diagramId('overview');
const payments = diagramId('payments');
const third = diagramId('third');
const customer = elementId('customer');
const cardVault = elementId('card-vault');
const fraudCheck = elementId('fraud-check');
const api = elementId('payments-api');
const score = elementId('score');
const zone = elementId('payments-zone');

const withThird: Model = Result.getOrThrow(
  addDiagram(sharedModel, { id: third, title: 'Third' }),
);

const ids = (entries: readonly { element: { id: string } }[]): string[] =>
  entries.map(({ element }) => element.id);

const placementOf = (
  placements: readonly Placement[],
  id: ElementId,
): Placement | undefined => placements.find(({ element }) => element === id);

const show = (model: Model, diagram = overview): void => {
  modelStore.setState({ ...initialState(model), activeDiagram: diagram }, true);
  resetAnnouncements();
};

describe('what Add existing element offers', () => {
  it('lists the elements the diagram does not place, with the diagrams that do, and no flow that needs one of them', () => {
    const offered = existingEntries(sharedModel, overview);
    expect(ids(offered)).toEqual([cardVault, fraudCheck]);
    expect(offered.map(({ diagrams }) => diagrams.map(({ id }) => id))).toEqual(
      [[payments], [payments]],
    );
  });

  it('lists after the elements each flow the diagram leaves out between two it places', () => {
    const left = Result.getOrThrow(
      unplaceElement(sharedModel, payments, elementId('charge')),
    );

    expect(ids(existingEntries(left, payments))).toEqual([
      customer,
      elementId('web-app'),
      elementId('charge'),
    ]);
  });

  it('offers every element but the flows on an empty diagram, and nothing on a diagram the model lacks', () => {
    expect(existingEntries(withThird, third)).toHaveLength(7);
    expect(existingEntries(sharedModel, diagramId('missing'))).toEqual([]);
  });
});

describe('where Add existing element places what is picked', () => {
  const centre = { x: 500, y: 500 };

  it('keeps the layout and the sizes the picks have on their first diagram, centred on the view', () => {
    const placed = existingPlacements(
      sharedModel,
      overview,
      [fraudCheck, cardVault],
      centre,
      false,
    );
    expect(placed.map(({ element }) => element)).toEqual([
      cardVault,
      fraudCheck,
    ]);
    expect(placementOf(placed, fraudCheck)).toMatchObject({
      position: { x: 230, y: 470 },
      size: { width: 140, height: 60 },
    });
    expect(placementOf(placed, cardVault)).toMatchObject({
      position: { x: 650, y: 470 },
      size: { width: 120, height: 60 },
    });
  });

  it('sets the picks of each diagram side by side, clear of one another', () => {
    const placed = existingPlacements(
      withThird,
      third,
      [fraudCheck, customer],
      centre,
      false,
    );
    expect(placementOf(placed, customer)).toMatchObject({
      position: { x: 345, y: 470 },
      size: { width: 120, height: 60 },
    });
    expect(placementOf(placed, fraudCheck)).toMatchObject({
      position: { x: 515, y: 470 },
    });
  });

  it('takes a trust boundary at the shape of its first placement', () => {
    expect(
      placementOf(
        existingPlacements(withThird, third, [zone], centre, false),
        zone,
      ),
    ).toEqual({
      element: zone,
      shape: {
        kind: 'box',
        position: { x: 380, y: 430 },
        size: { width: 240, height: 140 },
      },
    });
  });

  it('takes a trust boundary curve whole, every point moved by the one offset that centres it', () => {
    const arch = [
      { x: 380, y: 280 },
      { x: 500, y: 140 },
      { x: 620, y: 280 },
    ];
    const curved = Result.getOrThrow(
      setBoundaryShape(withThird, overview, zone, {
        kind: 'curve',
        waypoints: arch,
      }),
    );

    expect(
      placementOf(
        existingPlacements(curved, third, [zone], centre, false),
        zone,
      ),
    ).toEqual({
      element: zone,
      shape: {
        kind: 'curve',
        waypoints: arch.map(({ x, y }) => ({ x, y: y + 290 })),
      },
    });
  });

  it('leaves out a flow while an end of it is off the diagram', () => {
    expect(
      existingPlacements(sharedModel, overview, [score], centre, false),
    ).toEqual([]);
  });

  it('places a flow picked by itself between its ends where they are, without the bends it has elsewhere', () => {
    const charge = elementId('charge');
    const left = Result.getOrThrow(
      unplaceElement(
        Result.getOrThrow(
          setFlowWaypoints(sharedModel, overview, charge, [{ x: 600, y: 90 }]),
        ),
        payments,
        charge,
      ),
    );

    expect(existingPlacements(left, payments, [charge], centre, false)).toEqual(
      [{ element: charge, waypoints: [], source: {}, target: {} }],
    );
  });

  it('leaves out a pick the diagram already places', () => {
    expect(
      existingPlacements(sharedModel, overview, [customer], centre, false),
    ).toEqual([]);
  });
});

describe('the flows Add existing element can bring', () => {
  const centre = { x: 500, y: 500 };
  const routed: Model = Result.getOrThrow(
    setFlowWaypoints(withThird, payments, score, [{ x: 200, y: 60 }]),
  );

  it('are those whose two ends are on the diagram once the picks are, one of them picked', () => {
    expect(connectingFlows(sharedModel, overview, [fraudCheck])).toEqual([
      score,
    ]);
    expect(connectingFlows(sharedModel, overview, [cardVault])).toEqual([]);
    expect(connectingFlows(withThird, third, [fraudCheck])).toEqual([]);
    expect(connectingFlows(withThird, third, [fraudCheck, api])).toEqual([
      score,
    ]);
  });

  it('are none between two elements the diagram already places, which the list offers by itself', () => {
    const left = Result.getOrThrow(
      placeElement(
        sharedModel,
        overview,
        existingPlacements(
          sharedModel,
          overview,
          [fraudCheck],
          centre,
          false,
        )[0],
      ),
    );
    expect(connectingFlows(left, overview, [cardVault])).toEqual([]);
  });

  it('keep their route between two picks that keep their layout, and otherwise run without bends', () => {
    const together = existingPlacements(
      routed,
      overview,
      [fraudCheck],
      centre,
      true,
    );
    expect(placementOf(together, score)).toEqual({
      element: score,
      waypoints: [],
      source: {},
      target: {},
    });
    const moved = existingPlacements(
      Result.getOrThrow(unplaceElement(routed, overview, api)),
      third,
      [fraudCheck, api],
      centre,
      true,
    );
    const at = placementOf(moved, fraudCheck);
    const bend = placementOf(moved, score);
    assert(at !== undefined && 'position' in at);
    assert(bend !== undefined && 'source' in bend);
    expect(moved.at(-1)).toBe(bend);
    expect(bend.waypoints).toEqual([
      { x: at.position.x + 160, y: at.position.y - 40 },
    ]);
  });

  it('come in the one undo step, are selected and counted apart from the elements', () => {
    show(sharedModel);

    addExisting([fraudCheck], { x: 0, y: 0 }, true);
    expect(modelStore.getState().past).toHaveLength(1);
    expect(modelStore.getState().selection).toEqual([fraudCheck, score]);
    expect(currentAnnouncement().message).toContain('1 element');
    expect(currentAnnouncement().message).toContain('1 flow');
    expect(
      drawnAt(modelStore.getState().present, 0).find(({ id }) => id === score),
    ).toMatchObject({
      source: { kind: 'attached', element: fraudCheck },
      target: { kind: 'attached', element: api },
    });

    dispatch(Action.Undo());
    expect(modelStore.getState().present).toBe(sharedModel);
  });
});

describe('Add existing element', () => {
  it('places the picks as one undo step and selects them', () => {
    show(sharedModel);

    expect(addExisting([cardVault, fraudCheck], { x: 0, y: 0 }, false)).toBe(
      true,
    );
    const present = modelStore.getState().present;
    expect(diagramsOf(present, cardVault).map(({ id }) => id)).toEqual([
      overview,
      payments,
    ]);
    expect(present.elements).toBe(sharedModel.elements);
    expect(present.threats).toBe(sharedModel.threats);
    expect(modelStore.getState().past).toHaveLength(1);
    expect(modelStore.getState().selection).toEqual([cardVault, fraudCheck]);
    expect(currentAnnouncement().message).toContain('High level');

    dispatch(Action.Undo());
    expect(modelStore.getState().present).toBe(sharedModel);
  });

  it('attaches a flow on the diagram whose end was drawn away from an added element, and places no flow nobody picked', () => {
    show(sharedModel);

    addExisting([cardVault], { x: 0, y: 0 }, false);
    const present = modelStore.getState().present;
    expect(drawnAt(present, 0).find(({ id }) => id === 'charge')).toMatchObject(
      { target: { kind: 'attached', element: cardVault } },
    );
    expect(diagramsOf(present, score).map(({ id }) => id)).toEqual([payments]);
  });

  it('opens nothing and says so where the diagram places every element', () => {
    show(sampleModel, mainDiagram);

    openAddExisting();

    expect(offersExisting(modelStore.getState())).toBe(false);
    expect(currentAnnouncement().line).toContain('Main');
  });

  it('puts back a flow the diagram leaves out as one undo step, with its threats, and says a flow was added', () => {
    show(sharedModel);
    addExisting([cardVault, fraudCheck], { x: 0, y: 0 }, false);
    const { present } = modelStore.getState();
    resetAnnouncements();
    expect(ids(existingEntries(present, overview))).toEqual([score]);
    expect(offersExisting(modelStore.getState())).toBe(true);

    expect(addExisting([score], { x: 0, y: 0 }, true)).toBe(true);

    const after = modelStore.getState();
    expect(after.present.elements).toBe(present.elements);
    expect(after.present.threats).toBe(present.threats);
    expect(diagramsOf(after.present, score).map(({ id }) => id)).toEqual([
      overview,
      payments,
    ]);
    expect(after.past).toHaveLength(2);
    expect(after.selection).toEqual([score]);
    expect(currentAnnouncement().message).toBe('1 flow added.');
    expect(offersExisting(after)).toBe(false);
  });
});
