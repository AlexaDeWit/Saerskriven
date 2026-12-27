import { Result } from 'effect';
import {
  diagramId,
  drawnOn,
  elementId,
  elementIn,
  placementIn,
  sharedModel,
  validModel,
} from '../fixtures.js';
import { addDiagram } from './diagram-operations.js';
import { firstDrawings, placementOn } from './drawing.js';
import {
  removeElement,
  renameElement,
  setAccent,
  setElementProperties,
} from './element-operations.js';
import { selectionFragment } from './fragment.js';
import {
  reconnectFlow,
  setAwayEndPosition,
  setFlowEndPosition,
} from './flow-operations.js';
import type { ElementId } from './ids.js';
import { OperationFailure } from './operation-failures.js';
import type { Model } from './parse.js';
import {
  errorOf,
  mainDiagram,
  modelOf,
  operationContract,
} from './operations.fixtures.js';
import {
  elementsToPlace,
  placeElement,
  placementAsElsewhere,
  setElementBoxes,
  unplaceElement,
} from './placement-operations.js';

const overview = diagramId('overview');
const payments = diagramId('payments');
const api = elementId('payments-api');
const vault = elementId('card-vault');
const charge = elementId('charge');
const fraud = elementId('fraud-check');

const vaultBox = {
  element: vault,
  position: { x: 660.04, y: 180 },
  size: { width: 120, height: 60 },
};

const flowFacts = (model: Model, id: string) => {
  const held = model.elements.find((element) => element.id === id);
  return held?.kind === 'flow' ? held : undefined;
};

describe('placeElement', () => {
  it('draws the element it places on a second diagram, as the same element', () => {
    const placed = modelOf(placeElement(sharedModel, overview, vaultBox, 1));
    expect(placed.elements).toBe(sharedModel.elements);
    expect(drawnOn(placed, 'overview', 'card-vault')).toMatchObject({
      name: 'Card vault',
      position: { x: 660, y: 180 },
    });
    expect(placed.threats).toBe(sharedModel.threats);
  });

  it('attaches a flow end drawn away from the element it places there', () => {
    expect(flowFacts(sharedModel, 'charge')?.target).toMatchObject({
      kind: 'attached',
    });
    expect(drawnOn(sharedModel, 'overview', 'charge')).toMatchObject({
      target: { kind: 'away', element: 'card-vault' },
    });
    const placed = modelOf(placeElement(sharedModel, overview, vaultBox));
    expect(drawnOn(placed, 'overview', 'charge')).toMatchObject({
      target: { kind: 'attached', element: 'card-vault' },
    });
  });

  it('refuses an element its diagram already places', () => {
    expect(
      errorOf(placeElement(sharedModel, payments, { ...vaultBox })),
    ).toMatchObject({
      _tag: 'ElementAlreadyOnDiagram',
      elementId: vault,
      diagramId: payments,
    });
  });

  it.each([
    {
      named: 'geometry of another kind',
      placement: { element: vault, waypoints: [], source: {}, target: {} },
    },
    {
      named: 'a flow end attached to an element its diagram does not place',
      placement: {
        element: elementId('score'),
        waypoints: [],
        source: {},
        target: {},
      },
    },
    {
      named: 'a flow end drawn away from an element its diagram places',
      placement: {
        element: elementId('score'),
        waypoints: [],
        source: { position: { x: 0, y: 0 } },
        target: { position: { x: 40, y: 0 } },
      },
    },
  ])('refuses $named', ({ placement }) => {
    expect(
      errorOf(placeElement(sharedModel, overview, placement)),
    ).toMatchObject({ _tag: 'InvalidPlacement', diagramId: overview });
  });

  it('refuses an element the model does not hold, and a diagram it does not hold', () => {
    expect(
      errorOf(
        placeElement(sharedModel, overview, {
          ...vaultBox,
          element: elementId('ghost'),
        }),
      ),
    ).toMatchObject({ _tag: 'UnknownElement' });
    expect(
      errorOf(placeElement(sharedModel, diagramId('ghost'), vaultBox)),
    ).toMatchObject({ _tag: 'UnknownDiagram' });
  });
});

describe('placementAsElsewhere', () => {
  const third = diagramId('third');
  const withThird = modelOf(
    addDiagram(sharedModel, { id: third, title: 'Third' }),
  );
  const copied = (model: Model, id: ElementId): Model => {
    const placement = placementAsElsewhere(model, third, id);
    if (placement === undefined) {
      throw new Error(`no diagram draws ${id}`);
    }
    return modelOf(placeElement(model, third, placement));
  };

  it('draws a node as the first other diagram does', () => {
    expect(drawnOn(copied(withThird, api), 'third', 'payments-api')).toEqual(
      drawnOn(sharedModel, 'overview', 'payments-api'),
    );
  });

  it('attaches a flow end to an element the diagram draws, and draws the other where it stood', () => {
    const flow = drawnOn(
      copied(copied(withThird, api), charge),
      'third',
      'charge',
    );
    const [source, target] =
      flow?.kind === 'flow' ? [flow.source, flow.target] : [];
    const ends = [source, target];
    expect(ends).toContainEqual(
      expect.objectContaining({ kind: 'attached', element: api }),
    );
    expect(ends).toContainEqual(expect.objectContaining({ kind: 'away' }));
  });

  it('has nothing to copy where no other diagram draws the element, or none holds it', () => {
    expect(placementAsElsewhere(sharedModel, payments, vault)).toBeUndefined();
    expect(
      placementAsElsewhere(sharedModel, payments, elementId('no-such')),
    ).toBeUndefined();
  });
});

describe('unplaceElement', () => {
  it('takes one placement off and keeps the element, its threats and its other placements', () => {
    const unplaced = modelOf(unplaceElement(sharedModel, overview, api));
    expect(drawnOn(unplaced, 'overview', 'payments-api')).toBeUndefined();
    expect(drawnOn(unplaced, 'payments', 'payments-api')).toBeDefined();
    expect(unplaced.elements).toBe(sharedModel.elements);
    expect(unplaced.threats).toBe(sharedModel.threats);
  });

  it("draws a flow end away at the element's anchor there, and keeps it attached", () => {
    const unplaced = modelOf(unplaceElement(sharedModel, overview, api, 0));
    expect(drawnOn(unplaced, 'overview', 'card-details')).toMatchObject({
      target: {
        kind: 'away',
        element: 'payments-api',
        position: { x: 490, y: 210 },
      },
    });
    expect(flowFacts(unplaced, 'card-details')?.target).toEqual({
      kind: 'attached',
      element: 'payments-api',
    });
  });

  it('puts the element back as it was, its flows attached again', () => {
    const placement = placementIn(sharedModel, 'payments-api');
    const overviewPlacement = sharedModel.diagrams[0].placements.find(
      ({ element }) => element === api,
    );
    const back = modelOf(
      placeElement(
        modelOf(unplaceElement(sharedModel, overview, api)),
        overview,
        overviewPlacement ?? placement,
      ),
    );
    expect(drawnOn(back, 'overview', 'card-details')).toEqual(
      drawnOn(sharedModel, 'overview', 'card-details'),
    );
  });

  it('refuses the last placement, which only removing the element takes away', () => {
    expect(errorOf(unplaceElement(sharedModel, payments, fraud))).toEqual(
      expect.objectContaining({
        _tag: 'LastPlacement',
        elementId: fraud,
        diagramId: payments,
      }),
    );
  });

  it('refuses an element its diagram does not place', () => {
    expect(errorOf(unplaceElement(sharedModel, overview, fraud))).toMatchObject(
      { _tag: 'ElementNotOnDiagram' },
    );
  });
});

describe('an element placed on several diagrams', () => {
  it('takes a new name on every diagram, and an accent on one', () => {
    const renamed = modelOf(renameElement(sharedModel, api, 'Gateway'));
    expect(drawnOn(renamed, 'overview', 'payments-api')?.name).toBe('Gateway');
    expect(drawnOn(renamed, 'payments', 'payments-api')?.name).toBe('Gateway');
    const accented = modelOf(setAccent(sharedModel, payments, [api], 'l3'));
    expect(drawnOn(accented, 'payments', 'payments-api')?.accent).toBe('l3');
    expect(drawnOn(accented, 'overview', 'payments-api')?.accent).toBe('s1');
  });

  it('reconnects a flow on every diagram, drawn away where the new end is not placed', () => {
    const reconnected = modelOf(
      reconnectFlow(sharedModel, payments, charge, 'source', fraud, 'top'),
    );
    expect(drawnOn(reconnected, 'payments', 'charge')).toMatchObject({
      source: { kind: 'attached', element: 'fraud-check', side: 'top' },
    });
    expect(drawnOn(reconnected, 'overview', 'charge')).toMatchObject({
      source: {
        kind: 'away',
        element: 'fraud-check',
        position: { x: 490, y: 210 },
      },
    });
  });

  it('frees a flow end on every diagram, each where it was drawn', () => {
    const freed = modelOf(
      setFlowEndPosition(sharedModel, payments, charge, 'target', {
        x: 700,
        y: 130,
      }),
    );
    expect(drawnOn(freed, 'payments', 'charge')).toMatchObject({
      target: { kind: 'free', position: { x: 700, y: 130 } },
    });
    expect(drawnOn(freed, 'overview', 'charge')).toMatchObject({
      target: { kind: 'free', position: { x: 680, y: 210 } },
    });
  });

  it('frees an end drawn away at a position, on every diagram', () => {
    const freed = modelOf(
      setFlowEndPosition(sharedModel, overview, charge, 'target', {
        x: 700,
        y: 260,
      }),
    );
    expect(drawnOn(freed, 'overview', 'charge')).toMatchObject({
      target: { kind: 'free', position: { x: 700, y: 260 } },
    });
    expect(drawnOn(freed, 'payments', 'charge')).toMatchObject({
      target: { kind: 'free', position: { x: 520, y: 130 } },
    });
  });

  it('moves an end drawn away and keeps it attached', () => {
    const moved = modelOf(
      setAwayEndPosition(
        sharedModel,
        overview,
        charge,
        'target',
        {
          x: 700.04,
          y: 260,
        },
        1,
      ),
    );
    expect(drawnOn(moved, 'overview', 'charge')).toMatchObject({
      target: {
        kind: 'away',
        element: 'card-vault',
        position: { x: 700, y: 260 },
      },
    });
    expect(moved.elements).toBe(sharedModel.elements);
  });

  it('moves no end that is not drawn away', () => {
    expect(
      errorOf(
        setAwayEndPosition(sharedModel, payments, charge, 'target', {
          x: 0,
          y: 0,
        }),
      ),
    ).toMatchObject({ _tag: 'FlowEndNotAway', side: 'target' });
  });

  it('goes from every diagram when removed, each flow freed at its anchor there', () => {
    const removed = modelOf(removeElement(sharedModel, api));
    expect(
      removed.diagrams.flatMap(({ placements }) => placements),
    ).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ element: api })]),
    );
    expect(drawnOn(removed, 'overview', 'charge')).toMatchObject({
      source: { kind: 'free', position: { x: 490, y: 210 } },
    });
    expect(drawnOn(removed, 'payments', 'charge')).toMatchObject({
      source: { kind: 'free', position: { x: 310, y: 130 } },
    });
    expect(removed.threats.map(({ id }) => id)).toEqual([
      'threat-charge-replay',
    ]);
  });

  it('relates a boundary to an element only another diagram places', () => {
    const related = modelOf(
      setElementProperties(sharedModel, elementId('payments-zone'), {
        kind: 'trust-boundary',
        containedElements: [api, vault, fraud],
      }),
    );
    expect(
      related.elements.find(({ id }) => id === 'payments-zone'),
    ).toMatchObject({ containedElements: [api, vault, fraud] });
  });

  it('copies a flow end drawn away as a free end, where it was drawn', () => {
    const fragment = modelOf(
      selectionFragment(sharedModel, overview, [charge]),
    );
    expect(flowFacts(fragment, 'charge')?.target).toEqual({ kind: 'free' });
    expect(drawnOn(fragment, 'overview', 'charge')).toMatchObject({
      target: { kind: 'free', position: { x: 680, y: 210 } },
    });
  });

  it('keeps its placement on a diagram it was not edited on', () => {
    const renamed = modelOf(renameElement(sharedModel, api, 'Gateway'));
    expect(placementOn(renamed.diagrams[1], api)).toBe(
      placementOn(sharedModel.diagrams[1], api),
    );
  });
});

describe('firstDrawings', () => {
  it('pairs every element once with the first diagram drawing it, in diagram and draw order', () => {
    const drawings = firstDrawings(sharedModel);
    expect(drawings.map(({ element }) => element.id)).toEqual([
      'payments-zone',
      'customer',
      'web-app',
      'payments-api',
      'legend',
      'sign-in',
      'card-details',
      'charge',
      'fraud-check',
      'card-vault',
      'score',
    ]);
    expect(
      drawings.find(({ element }) => element.id === 'payments-api'),
    ).toMatchObject({ diagram: { id: 'overview' }, drawn: { accent: 's1' } });
  });

  it('covers only the diagrams it is given', () => {
    expect(
      firstDrawings(sharedModel, [sharedModel.diagrams[1]]).map(
        ({ element, diagram }) => [element.id, diagram.id],
      ),
    ).toContainEqual(['payments-api', 'payments']);
  });
});

describe('setElementBoxes', () => {
  const customer = elementId('element-customer');
  const perimeter = elementId('element-perimeter');
  const customerBox = {
    position: { x: 25.04, y: 50 },
    size: { width: 160, height: 80 },
  };
  const moved = new Map([
    [customer, customerBox],
    [
      perimeter,
      {
        position: { x: 250, y: 25 },
        size: { width: 600.123, height: 300 },
      },
    ],
  ]);

  it('moves a node and a box boundary, stored at the decimals given, and keeps the rest', () => {
    const next = modelOf(setElementBoxes(validModel, mainDiagram, moved, 1));
    expect(elementIn(next, customer)).toEqual({
      ...elementIn(validModel, customer),
      position: { x: 25, y: 50 },
    });
    expect(elementIn(next, perimeter)).toEqual({
      ...elementIn(validModel, perimeter),
      shape: {
        kind: 'box',
        position: { x: 250, y: 25 },
        size: { width: 600.1, height: 300 },
      },
    });
    expect(next.elements).toBe(validModel.elements);
    expect(
      next.diagrams[0].placements.filter(
        (placement, index) =>
          placement !== validModel.diagrams[0].placements[index],
      ),
    ).toHaveLength(2);
    expect(modelOf(setElementBoxes(next, mainDiagram, moved, 1))).toBe(next);
  });

  it('refuses an element the diagram does not draw, and one with no box', () => {
    expect(
      errorOf(
        setElementBoxes(
          validModel,
          mainDiagram,
          new Map([[elementId('missing'), customerBox]]),
        ),
      ),
    ).toEqual(
      OperationFailure.UnknownElement({ elementId: elementId('missing') }),
    );
    for (const id of ['element-order-flow', 'element-billing-zone']) {
      expect(
        errorOf(
          setElementBoxes(
            validModel,
            mainDiagram,
            new Map([[elementId(id), customerBox]]),
          ),
        ),
      ).toEqual(
        OperationFailure.NotBoxElement({
          elementId: elementId(id),
          diagramId: mainDiagram,
        }),
      );
    }
  });
});

const refusal = (outcome: ReturnType<typeof elementsToPlace>) =>
  Result.isFailure(outcome) ? outcome.failure : undefined;

describe('elementsToPlace', () => {
  it('names the elements to move, or none where none is named, and those to keep', () => {
    expect(
      elementsToPlace(validModel, mainDiagram, {
        elements: [elementId('element-perimeter')],
        pinned: [elementId('element-db')],
        contain: [
          {
            boundary: elementId('element-perimeter'),
            elements: [elementId('element-api')],
          },
          {
            boundary: elementId('element-perimeter'),
            elements: [elementId('element-customer')],
          },
        ],
      }),
    ).toEqual(
      Result.succeed({
        elements: new Set([elementId('element-perimeter')]),
        pinned: new Set([elementId('element-db')]),
        contain: new Map([
          [
            elementId('element-perimeter'),
            new Set([elementId('element-api'), elementId('element-customer')]),
          ],
        ]),
      }),
    );
    expect(elementsToPlace(validModel, mainDiagram, {})).toEqual(
      Result.succeed({
        elements: undefined,
        pinned: new Set(),
        contain: new Map(),
      }),
    );
  });

  it('refuses to put an element inside anything but a trust boundary', () => {
    expect(
      refusal(
        elementsToPlace(validModel, mainDiagram, {
          contain: [
            {
              boundary: elementId('element-api'),
              elements: [elementId('element-db')],
            },
          ],
        }),
      ),
    ).toEqual(
      OperationFailure.NotTrustBoundaryElement({
        elementId: elementId('element-api'),
      }),
    );
  });

  it('refuses an unknown diagram, an element the diagram does not draw, and one with no box', () => {
    expect(
      refusal(elementsToPlace(validModel, diagramId('missing'), {})),
    ).toEqual(
      OperationFailure.UnknownDiagram({ diagramId: diagramId('missing') }),
    );
    expect(
      refusal(
        elementsToPlace(validModel, mainDiagram, {
          pinned: [elementId('missing')],
        }),
      ),
    ).toEqual(
      OperationFailure.UnknownElement({ elementId: elementId('missing') }),
    );
    expect(
      refusal(
        elementsToPlace(validModel, mainDiagram, {
          elements: [elementId('element-billing-zone')],
        }),
      ),
    ).toEqual(
      OperationFailure.NotBoxElement({
        elementId: elementId('element-billing-zone'),
        diagramId: mainDiagram,
      }),
    );
  });
});

operationContract({
  setElementBoxes: {
    input: validModel,
    run: (model) =>
      setElementBoxes(
        model,
        mainDiagram,
        new Map([
          [
            elementId('element-perimeter'),
            {
              position: { x: 0, y: 0 },
              size: { width: 900, height: 400 },
            },
          ],
        ]),
      ),
  },
  placeElement: {
    input: sharedModel,
    run: (model) => placeElement(model, overview, vaultBox),
  },
  unplaceElement: {
    input: sharedModel,
    run: (model) => unplaceElement(model, overview, api),
  },
  'reconnectFlow across diagrams': {
    input: sharedModel,
    run: (model) => reconnectFlow(model, payments, charge, 'source', fraud),
  },
  'removeElement of a shared element': {
    input: sharedModel,
    run: (model) => removeElement(model, api),
  },
  'setFlowEndPosition freeing an end drawn away': {
    input: sharedModel,
    run: (model) =>
      setFlowEndPosition(model, overview, charge, 'target', { x: 0, y: 0 }),
  },
  setAwayEndPosition: {
    input: sharedModel,
    run: (model) =>
      setAwayEndPosition(model, overview, charge, 'target', { x: 0, y: 0 }),
  },
});
