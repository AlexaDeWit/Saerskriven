import { Result } from 'effect';
import {
  attached,
  boxAt,
  elementId,
  flowBetween,
  flowIn,
  modelWith,
  validModel,
} from '../fixtures.js';
import { addElement } from './element-operations.js';
import { drawnElementSchema } from './drawn-elements.js';
import {
  flowsToRoute,
  reconnectFlow,
  reverseFlow,
  setFlowDirection,
  setFlowEndPosition,
  setFlowRoutes,
  setFlowWaypoints,
} from './flow-operations.js';
import { OperationFailure } from './operation-failures.js';
import {
  errorOf,
  flowInput,
  mainDiagram,
  modelOf,
  noisyDiagram,
  noisyFlow,
  noisyModel,
  note,
  operationContract,
  withNote,
  writeFlow,
} from './operations.fixtures.js';

const orderFlow = elementId('element-order-flow');
const customer = elementId('element-customer');

describe('setFlowWaypoints', () => {
  const before = modelOf(addElement(validModel, mainDiagram, writeFlow));
  it('preserves the flow metadata and model while changing ordered route points', () => {
    const snapshot = structuredClone(before);
    const waypoints = [
      { x: -10.5, y: 30 },
      { x: 400, y: 100 },
    ];
    const next = modelOf(
      setFlowWaypoints(before, mainDiagram, writeFlow.id, waypoints),
    );
    expect(flowIn(next, writeFlow.id)).toEqual({ ...writeFlow, waypoints });
    expect(before).toEqual(snapshot);
    expect(next.threats).toBe(before.threats);
    waypoints[0].x = 999;
    expect(flowIn(next, writeFlow.id).waypoints[0].x).toBe(-10.5);
    expect(
      modelOf(
        setFlowWaypoints(
          next,
          mainDiagram,
          writeFlow.id,
          flowIn(next, writeFlow.id).waypoints,
        ),
      ),
    ).toBe(next);
    expect(
      flowIn(
        modelOf(setFlowWaypoints(next, mainDiagram, writeFlow.id, [])),
        writeFlow.id,
      ).waypoints,
    ).toEqual([]);
  });
  it.each([
    [
      undefined,
      [
        { x: 250.123456, y: 99.98765 },
        { x: 300.55555, y: 150.44444 },
      ],
    ],
    [
      3,
      [
        { x: 250.123, y: 99.988 },
        { x: 300.556, y: 150.444 },
      ],
    ],
    [
      1,
      [
        { x: 250.1, y: 100 },
        { x: 300.6, y: 150.4 },
      ],
    ],
  ])(
    'stores every bend of the route at %s decimals, and leaves the free end as stored',
    (decimals, waypoints) => {
      const next = modelOf(
        setFlowWaypoints(
          noisyModel,
          noisyDiagram,
          noisyFlow,
          [
            { x: 250.123456, y: 99.98765 },
            { x: 300.55555, y: 150.44444 },
          ],
          decimals,
        ),
      );

      expect(flowIn(next, noisyFlow).waypoints).toEqual(waypoints);
      expect(flowIn(next, noisyFlow).target).toEqual(
        flowIn(noisyModel, noisyFlow).target,
      );
    },
  );

  it('keeps the model for the route the flow has, as given or as the decimals named would store it', () => {
    const held = flowIn(noisyModel, noisyFlow).waypoints;
    const rounded = modelOf(
      setFlowWaypoints(
        noisyModel,
        noisyDiagram,
        noisyFlow,
        [{ x: 250.14, y: 99.96 }],
        1,
      ),
    );

    expect(
      modelOf(setFlowWaypoints(noisyModel, noisyDiagram, noisyFlow, held, 1)),
    ).toBe(noisyModel);
    expect(flowIn(rounded, noisyFlow).waypoints).toEqual([
      { x: 250.1, y: 100 },
    ]);
    expect(
      modelOf(
        setFlowWaypoints(
          rounded,
          noisyDiagram,
          noisyFlow,
          [{ x: 250.13, y: 100.04 }],
          1,
        ),
      ),
    ).toBe(rounded);
  });

  it('refuses missing elements and other element kinds', () => {
    expect(
      errorOf(setFlowWaypoints(before, mainDiagram, elementId('missing'), [])),
    ).toEqual(
      OperationFailure.UnknownElement({ elementId: elementId('missing') }),
    );
    expect(
      errorOf(setFlowWaypoints(withNote, mainDiagram, note.id, [])),
    ).toEqual(OperationFailure.NotFlowElement({ elementId: note.id }));
  });
});

describe('setFlowRoutes', () => {
  const route = {
    sourceSide: 'bottom',
    targetSide: 'top',
    waypoints: [
      { x: 10.12345, y: 300 },
      { x: 500, y: 300 },
    ],
  } as const;

  it('pins an attached end to its side and replaces the bends, keeping a free end and the rest', () => {
    const next = modelOf(
      setFlowRoutes(validModel, mainDiagram, new Map([[orderFlow, route]]), 3),
    );
    const flow = flowIn(next, orderFlow);
    const held = flowIn(validModel, orderFlow);
    expect([held.source.kind, held.target.kind]).toEqual(['attached', 'free']);
    expect(flow).toEqual({
      ...held,
      source: { ...held.source, side: 'bottom' },
      target: held.target,
      waypoints: [
        { x: 10.123, y: 300 },
        { x: 500, y: 300 },
      ],
    });
    expect(next.threats).toBe(validModel.threats);
    expect(
      modelOf(
        setFlowRoutes(next, mainDiagram, new Map([[orderFlow, route]]), 3),
      ),
    ).toBe(next);
  });

  it('stores the bends as given without decimals, and leaves a flow left out as it was', () => {
    const next = modelOf(
      setFlowRoutes(
        noisyModel,
        noisyDiagram,
        new Map([
          [noisyFlow, { targetSide: 'left', waypoints: [{ x: 1, y: 2 }] }],
        ]),
      ),
    );
    expect(flowIn(next, noisyFlow).target).toEqual(
      flowIn(noisyModel, noisyFlow).target,
    );
    expect(flowIn(next, noisyFlow).waypoints).toEqual([{ x: 1, y: 2 }]);
    expect(modelOf(setFlowRoutes(next, noisyDiagram, new Map()))).toBe(next);
  });

  it('refuses a flow the diagram does not draw, and another element kind', () => {
    expect(
      errorOf(
        setFlowRoutes(
          validModel,
          mainDiagram,
          new Map([[elementId('missing'), route]]),
        ),
      ),
    ).toEqual(
      OperationFailure.UnknownElement({ elementId: elementId('missing') }),
    );
    expect(
      errorOf(
        setFlowRoutes(withNote, mainDiagram, new Map([[note.id, route]])),
      ),
    ).toEqual(OperationFailure.NotFlowElement({ elementId: note.id }));
  });
});

const selected = (named: Parameters<typeof flowsToRoute>[2]) =>
  Result.map(flowsToRoute(withNote, mainDiagram, named), (flows) => [...flows]);

describe('flowsToRoute', () => {
  it('selects every flow where nothing is named, and only those named otherwise', () => {
    expect(selected({})).toEqual(Result.succeed([orderFlow]));
    expect(selected({ elements: [customer] })).toEqual(
      Result.succeed([orderFlow]),
    );
    expect(selected({ elements: [elementId('element-db')] })).toEqual(
      Result.succeed([]),
    );
    expect(selected({ flows: [], elements: [] })).toEqual(Result.succeed([]));
  });

  it('refuses an element no flow end attaches to', () => {
    for (const id of [elementId('element-perimeter'), orderFlow, note.id]) {
      expect(selected({ elements: [id] })).toEqual(
        Result.fail(OperationFailure.NotFlowAnchor({ elementId: id })),
      );
    }
  });
});

describe('reconnectFlow', () => {
  it('changes one endpoint and retains identity, metadata, bends, and threat links', () => {
    const id = elementId('element-order-flow');
    const before = flowIn(validModel, id);
    const after = modelOf(
      reconnectFlow(
        validModel,
        mainDiagram,
        id,
        'target',
        elementId('element-db'),
      ),
    );
    expect(flowIn(after, id)).toEqual({
      ...before,
      target: { kind: 'attached', element: elementId('element-db') },
    });
    expect(after.threats).toBe(validModel.threats);
    expect(
      reconnectFlow(after, mainDiagram, id, 'target', elementId('element-db')),
    ).toEqual(Result.succeed(after));
  });

  it.each([
    ['element-order-flow', 'target', 'element-customer', 'InvalidFlowEndpoint'],
    ['element-order-flow', 'target', 'missing', 'InvalidFlowEndpoint'],
    ['element-api', 'source', 'element-db', 'NotFlowElement'],
    ['missing', 'source', 'element-db', 'UnknownElement'],
  ] as const)(
    'refuses to reconnect %s at its %s to %s with %s',
    (id, side, reference, tag) => {
      expect(
        errorOf(
          reconnectFlow(
            validModel,
            mainDiagram,
            elementId(id),
            side,
            elementId(reference),
          ),
        )?._tag,
      ).toBe(tag);
    },
  );

  it('takes a target exactly where addElement takes a new flow ending there', () => {
    const drawn = modelOf(addElement(withNote, mainDiagram, writeFlow));
    const ends = [
      ...drawn.diagrams[0].placements.map(({ element }) => element),
      elementId('missing'),
    ];
    const reconnects = (end: string) =>
      Result.isSuccess(
        reconnectFlow(
          drawn,
          mainDiagram,
          writeFlow.id,
          'target',
          elementId(end),
        ),
      );
    const adds = (end: string) =>
      Result.isSuccess(
        addElement(
          drawn,
          mainDiagram,
          drawnElementSchema.parse({
            ...flowInput,
            id: 'element-probe-flow',
            target: { kind: 'attached', element: end },
          }),
        ),
      );
    expect(ends.filter(reconnects)).toEqual(['element-customer', 'element-db']);
    expect(ends.filter(adds)).toEqual(ends.filter(reconnects));
  });

  it('pins an end to a side of the element it already names, and releases it', () => {
    const id = elementId('element-order-flow');
    const before = flowIn(validModel, id);
    const element =
      before.source.kind === 'attached' ? before.source.element : undefined;
    if (element === undefined) {
      throw new Error('The fixture flow starts attached');
    }
    const pinned = modelOf(
      reconnectFlow(validModel, mainDiagram, id, 'source', element, 'bottom'),
    );
    expect(flowIn(pinned, id)).toEqual({
      ...before,
      source: { kind: 'attached', element, side: 'bottom' },
    });
    expect(
      modelOf(
        reconnectFlow(pinned, mainDiagram, id, 'source', element, 'bottom'),
      ),
    ).toBe(pinned);
    const released = modelOf(
      reconnectFlow(pinned, mainDiagram, id, 'source', element),
    );
    expect(flowIn(released, id).source).toEqual({ kind: 'attached', element });
    expect(
      flowIn(
        modelOf(
          reconnectFlow(
            pinned,
            mainDiagram,
            id,
            'source',
            elementId('element-db'),
          ),
        ),
        id,
      ),
    ).toMatchObject({
      source: { kind: 'attached', element: elementId('element-db') },
    });
  });
});

describe('setFlowDirection', () => {
  it('makes a flow bidirectional and one-way again, keeping the model where nothing changes', () => {
    const id = elementId('element-order-flow');
    const before = flowIn(validModel, id);
    expect(before.bidirectional).toBe(false);
    expect(modelOf(setFlowDirection(validModel, id, false))).toBe(validModel);
    const both = modelOf(setFlowDirection(validModel, id, true));
    expect(flowIn(both, id)).toEqual({ ...before, bidirectional: true });
    expect(flowIn(modelOf(setFlowDirection(both, id, false)), id)).toEqual(
      before,
    );
  });

  it('refuses missing elements and other element kinds', () => {
    expect(
      errorOf(setFlowDirection(validModel, elementId('element-api'), true))
        ?._tag,
    ).toBe('NotFlowElement');
    expect(
      errorOf(setFlowDirection(validModel, elementId('missing'), true))?._tag,
    ).toBe('UnknownElement');
  });
});

describe('setFlowEndPosition', () => {
  it('frees an attached end at the position though the other end is free, keeping the bends and the threat links', () => {
    const before = flowIn(validModel, orderFlow);
    const position = { x: 10, y: 20 };
    const next = modelOf(
      setFlowEndPosition(
        validModel,
        mainDiagram,
        orderFlow,
        'source',
        position,
      ),
    );
    expect(flowIn(next, orderFlow)).toEqual({
      ...before,
      source: { kind: 'free', position: { x: 10, y: 20 } },
    });
    expect(next.threats).toBe(validModel.threats);
    position.x = 999;
    expect(flowIn(next, orderFlow).source).toEqual({
      kind: 'free',
      position: { x: 10, y: 20 },
    });
  });

  it.each([
    [undefined, { x: 510.55555, y: 190.4444 }],
    [3, { x: 510.556, y: 190.444 }],
    [1, { x: 510.6, y: 190.4 }],
  ])(
    'stores the position of a free end at %s decimals, and leaves the bends as stored',
    (decimals, position) => {
      const next = modelOf(
        setFlowEndPosition(
          noisyModel,
          noisyDiagram,
          noisyFlow,
          'target',
          { x: 510.55555, y: 190.4444 },
          decimals,
        ),
      );

      expect(flowIn(next, noisyFlow).target).toEqual({
        kind: 'free',
        position,
      });
      expect(flowIn(next, noisyFlow).waypoints).toBe(
        flowIn(noisyModel, noisyFlow).waypoints,
      );
    },
  );

  it('keeps the model for an end already free there, as given or as the decimals named would store it', () => {
    const rounded = modelOf(
      setFlowEndPosition(
        noisyModel,
        noisyDiagram,
        noisyFlow,
        'target',
        { x: 9.96, y: 5 },
        1,
      ),
    );

    expect(
      modelOf(
        setFlowEndPosition(
          noisyModel,
          noisyDiagram,
          noisyFlow,
          'target',
          { x: 500.55555, y: 200.4444 },
          1,
        ),
      ),
    ).toBe(noisyModel);
    expect(
      modelOf(
        setFlowEndPosition(
          rounded,
          noisyDiagram,
          noisyFlow,
          'target',
          { x: 10.04, y: 5 },
          1,
        ),
      ),
    ).toBe(rounded);
  });

  it('frees a pinned end, leaving no side behind', () => {
    const pinned = modelOf(
      reconnectFlow(
        validModel,
        mainDiagram,
        orderFlow,
        'source',
        customer,
        'bottom',
      ),
    );
    expect(
      flowIn(
        modelOf(
          setFlowEndPosition(pinned, mainDiagram, orderFlow, 'source', {
            x: 0,
            y: 0,
          }),
        ),
        orderFlow,
      ).source,
    ).toEqual({ kind: 'free', position: { x: 0, y: 0 } });
  });

  it('moves an end already free, and keeps the model where the end already is', () => {
    const before = flowIn(validModel, orderFlow);
    expect(before.target).toEqual({
      kind: 'free',
      position: { x: 280, y: 160 },
    });
    expect(
      modelOf(
        setFlowEndPosition(validModel, mainDiagram, orderFlow, 'target', {
          x: 280,
          y: 160,
        }),
      ),
    ).toBe(validModel);
    expect(
      flowIn(
        modelOf(
          setFlowEndPosition(validModel, mainDiagram, orderFlow, 'target', {
            x: 300,
            y: 180,
          }),
        ),
        orderFlow,
      ),
    ).toEqual({
      ...before,
      target: { kind: 'free', position: { x: 300, y: 180 } },
    });
  });

  it('refuses missing elements and other element kinds', () => {
    expect(
      errorOf(
        setFlowEndPosition(
          validModel,
          mainDiagram,
          elementId('element-api'),
          'source',
          {
            x: 0,
            y: 0,
          },
        ),
      ),
    ).toEqual(
      OperationFailure.NotFlowElement({ elementId: elementId('element-api') }),
    );
    expect(
      errorOf(
        setFlowEndPosition(
          validModel,
          mainDiagram,
          elementId('missing'),
          'target',
          {
            x: 0,
            y: 0,
          },
        ),
      )?._tag,
    ).toBe('UnknownElement');
  });
});

describe('reverseFlow', () => {
  const bends = [
    { x: 200, y: 140 },
    { x: 240, y: 200 },
    { x: 260, y: 150 },
  ];
  const pinnedWithBends = modelOf(
    setFlowWaypoints(
      modelOf(
        reconnectFlow(
          validModel,
          mainDiagram,
          orderFlow,
          'source',
          customer,
          'bottom',
        ),
      ),
      mainDiagram,
      orderFlow,
      bends,
    ),
  );

  it('swaps the ends with their pinned side and position and reverses the bends, keeping the threat links', () => {
    const before = flowIn(pinnedWithBends, orderFlow);
    const reversed = modelOf(reverseFlow(pinnedWithBends, orderFlow));
    expect(flowIn(reversed, orderFlow)).toEqual({
      ...before,
      source: { kind: 'free', position: { x: 280, y: 160 } },
      target: { kind: 'attached', element: customer, side: 'bottom' },
      waypoints: [
        { x: 260, y: 150 },
        { x: 240, y: 200 },
        { x: 200, y: 140 },
      ],
    });
    expect(reversed.threats).toBe(pinnedWithBends.threats);
    const back = modelOf(reverseFlow(reversed, orderFlow));
    expect(back).not.toBe(reversed);
    expect(back).toEqual(pinnedWithBends);
  });

  it.each([
    ['whose one bend reads the same both ways', validModel, orderFlow],
    [
      'between two elements, with no bends',
      modelWith({
        elements: [
          boxAt('element-a', 0, 0),
          boxAt('element-b', 300, 0),
          flowBetween(attached('element-a'), attached('element-b'), []),
        ],
      }),
      elementId('el-flow'),
    ],
    [
      'looped on one element from two sides',
      modelWith({
        elements: [
          boxAt('element-a', 0, 0),
          flowBetween(
            { ...attached('element-a'), side: 'top' },
            { ...attached('element-a'), side: 'bottom' },
            [],
          ),
        ],
      }),
      elementId('el-flow'),
    ],
  ])('swaps the ends of a flow %s', (_, model, id) => {
    const before = flowIn(model, id);
    expect(flowIn(modelOf(reverseFlow(model, id)), id)).toEqual({
      ...before,
      source: before.target,
      target: before.source,
    });
  });

  it.each([
    [
      'attached to one element at both ends',
      attached('element-a'),
      [
        { x: 10, y: 10 },
        { x: 40, y: 60 },
        { x: 10, y: 10 },
      ],
    ],
    [
      'free at one point at both ends',
      { kind: 'free', position: { x: 5, y: 5 } },
      [],
    ],
  ])(
    'returns the same model for a flow %s, with bends that read the same both ways',
    (_, end, waypoints) => {
      const looped = modelWith({
        elements: [boxAt('element-a', 0, 0), flowBetween(end, end, waypoints)],
      });
      expect(modelOf(reverseFlow(looped, elementId('el-flow')))).toBe(looped);
    },
  );

  it('reverses the bends of a flow whose two ends are alike', () => {
    const end = { kind: 'free', position: { x: 5, y: 5 } };
    const looped = modelWith({
      elements: [
        flowBetween(end, end, [
          { x: 40, y: 10 },
          { x: 80, y: 60 },
        ]),
      ],
    });
    const before = flowIn(looped, 'el-flow');
    expect(
      flowIn(modelOf(reverseFlow(looped, elementId('el-flow'))), 'el-flow'),
    ).toEqual({
      ...before,
      source: end,
      target: end,
      waypoints: [
        { x: 80, y: 60 },
        { x: 40, y: 10 },
      ],
    });
  });

  it('refuses missing elements and other element kinds', () => {
    expect(
      errorOf(reverseFlow(validModel, elementId('element-api')))?._tag,
    ).toBe('NotFlowElement');
    expect(errorOf(reverseFlow(validModel, elementId('missing')))?._tag).toBe(
      'UnknownElement',
    );
  });
});

describe('flow operations', () => {
  operationContract({
    reverseFlow: {
      input: validModel,
      run: (model) => reverseFlow(model, orderFlow),
    },
    'setFlowEndPosition freeing the second end': {
      input: validModel,
      run: (model) =>
        setFlowEndPosition(model, mainDiagram, orderFlow, 'source', {
          x: 10,
          y: 20,
        }),
    },
    'setFlowEndPosition at one decimal': {
      input: noisyModel,
      run: (model) =>
        setFlowEndPosition(
          model,
          noisyDiagram,
          noisyFlow,
          'target',
          { x: 9.96, y: 5 },
          1,
        ),
    },
    'setFlowRoutes at one decimal': {
      input: noisyModel,
      run: (model) =>
        setFlowRoutes(
          model,
          noisyDiagram,
          new Map([[noisyFlow, { waypoints: [{ x: 250.14, y: 99.96 }] }]]),
          1,
        ),
    },
    'setFlowWaypoints at one decimal': {
      input: noisyModel,
      run: (model) =>
        setFlowWaypoints(
          model,
          noisyDiagram,
          noisyFlow,
          [{ x: 250.14, y: 99.96 }],
          1,
        ),
    },
  });
});
