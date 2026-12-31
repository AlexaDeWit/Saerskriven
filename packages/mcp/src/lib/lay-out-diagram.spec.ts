import { layoutDiagram } from '@saerskriven/canvas';
import { saerskrivenYamlCodec } from '@saerskriven/formats';
import type { Model } from '@saerskriven/model';
import {
  attached,
  boxAt,
  curveBoundary,
  flowBetween,
  flowFrom,
  modelWith,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { boundaryReachOn } from './boundary-reach.js';
import { applyBatch, type EditInput } from './batch.fixtures.js';
import { drawingChecks, problemsOf } from './drawing-checks.js';
import { editableModel } from './edit.fixtures.js';
import { modelEditSchema } from './edits.js';
import { largeModel, ownModel } from './large-model.fixtures.js';

const everyDiagram = (
  model: Model,
  direction?: 'right' | 'down',
): EditInput[] =>
  model.diagrams.map((diagram) => ({
    op: 'lay_out_diagram',
    diagram: diagram.id,
    ...(direction === undefined ? {} : { direction }),
  }));

const edited = (model: Model, edits: readonly EditInput[]): Model =>
  Result.getOrThrow(applyBatch(model, edits)).model;

const slantedSegments = (model: Model): string[] =>
  model.diagrams.flatMap((diagram) =>
    layoutDiagram(diagram, model).edges.flatMap((edge) => {
      const points = [edge.source, ...edge.waypoints, edge.target];
      return points
        .slice(1)
        .filter(
          (end, index) =>
            end.x !== points[index].x && end.y !== points[index].y,
        )
        .map(() => edge.id);
    }),
  );

const holdings = (model: Model): unknown[] =>
  model.diagrams.map((diagram) =>
    boundaryReachOn(diagram, model).map(({ boundary, holds }) => [
      boundary,
      new Set(holds),
    ]),
  );

const zone = (id: string, x: number, y: number) => ({
  kind: 'trust-boundary',
  id,
  name: id,
  description: '',
  outOfScope: false,
  reasonOutOfScope: '',
  shape: {
    kind: 'box',
    position: { x, y },
    size: { width: 300, height: 500 },
  },
});

const nodePlacements = (model: Model, id: string): unknown =>
  model.diagrams
    .flatMap((diagram) => diagram.placements)
    .find((placement) => placement.element === id);

describe.each([
  ['Saerskriven’s own model', ownModel(), 'right'],
  ['Saerskriven’s own model, flowing down', ownModel(), 'down'],
  ['sixteen copies of it', largeModel(16), 'right'],
] as const)(
  'lay_out_diagram on every diagram of %s',
  (_name, model, direction) => {
    const after = edited(model, everyDiagram(model, direction));
    const checks = drawingChecks(after);

    it('moves boxes and leaves none overlapping, no flow through a box and every segment at a right angle', () => {
      expect(after.diagrams).not.toEqual(model.diagrams);
      expect(checks.overlapping).toEqual([]);
      expect(checks.crossed).toEqual([]);
      expect(slantedSegments(after)).toEqual([]);
    });

    it('keeps every element, its id and name, and what each boundary holds', () => {
      expect(after.elements).toEqual(model.elements);
      expect(holdings(after)).toEqual(holdings(model));
      expect(checks.outside).toEqual([]);
    });

    it('changes nothing when it runs a second time', () => {
      expect(edited(after, everyDiagram(after, direction))).toBe(after);
    });
  },
);

const name = (index: number): string => `el-n${String(index).padStart(3, '0')}`;

describe('a layout too large for the file', () => {
  const model = modelWith({
    elements: [
      {
        kind: 'trust-boundary',
        id: 'el-wide',
        name: 'Wide',
        description: '',
        outOfScope: false,
        reasonOutOfScope: '',
        shape: {
          kind: 'box',
          position: { x: 0, y: 0 },
          size: { width: 100_000, height: 1000 },
        },
      },
      ...Array.from({ length: 120 }, (_, index) =>
        boxAt(
          name(index),
          100 + (index % 10) * 9100,
          100 + Math.floor(index / 10) * 60,
          'process',
          { width: 9000, height: 40 },
        ),
      ),
      ...Array.from({ length: 119 }, (_, index) =>
        flowFrom(`el-f${String(index)}`, name(index), name(index + 1)),
      ),
      {
        ...flowBetween(
          attached(name(0)),
          { kind: 'free', position: { x: 5000, y: 900 } },
          [],
        ),
        id: 'el-loose',
        name: 'Loose',
      },
    ],
  });

  it('keeps that boundary where it was, so the file it writes reads back with every boundary holding what it held', () => {
    const after = edited(model, everyDiagram(model));
    const read = saerskrivenYamlCodec.read(
      saerskrivenYamlCodec.write(after).output,
    );
    expect(Result.isSuccess(read)).toBe(true);
    expect(holdings(after)).toEqual(holdings(model));
    expect(nodePlacements(after, 'el-wide')).toBe(
      nodePlacements(model, 'el-wide'),
    );
  });
});

const problems = (model: Model): number =>
  problemsOf(drawingChecks(model)).length;

const crossing = (model: Model): ReadonlySet<string> =>
  new Set(
    model.diagrams.flatMap((diagram) =>
      boundaryReachOn(diagram, model).flatMap(({ crosses }) => crosses),
    ),
  );

const curveOn = (model: Model): readonly { x: number; y: number }[] =>
  model.diagrams[0].placements.flatMap((placement) =>
    'shape' in placement && placement.shape.kind === 'curve'
      ? placement.shape.waypoints
      : [],
  );

const rowsOf = (
  sources: readonly number[],
  targets: readonly number[],
  flows: readonly (readonly [number, number])[],
  ...others: readonly unknown[]
): Model =>
  modelWith({
    elements: [
      ...others,
      ...sources.map((y, at) => boxAt(`el-${String(at)}`, 100, y)),
      ...targets.map((y, at) =>
        boxAt(`el-${String(sources.length + at)}`, 600, y),
      ),
      ...flows.map(([from, to]) =>
        flowFrom(
          `el-f-${String(from)}-${String(to)}`,
          `el-${String(from)}`,
          `el-${String(to)}`,
        ),
      ),
    ],
  });

const upright = (top: number, bottom: number) =>
  curveBoundary('tb-curve', [
    { x: 400, y: top },
    { x: 400, y: bottom },
  ]);

const rowsIn = (laid: Model): number =>
  new Set(
    laid.diagrams[0].placements.flatMap((placement) =>
      'position' in placement ? [placement.position.y] : [],
    ),
  ).size;

describe('the layout lay_out_diagram keeps', () => {
  it('leaves no flows crossing where another order of a boundary avoids it', () => {
    const model = modelWith({
      elements: [
        zone('tb-one', 0, 0),
        zone('tb-two', 700, 0),
        ...['a', 'b', 'c'].map((id, at) =>
          boxAt(`el-${id}`, 50, 60 + at * 150),
        ),
        ...['c', 'a', 'b'].map((id, at) =>
          boxAt(`el-to-${id}`, 750, 60 + at * 150),
        ),
        ...['a', 'b', 'c'].map((id) =>
          flowFrom(`el-f-${id}`, `el-${id}`, `el-to-${id}`),
        ),
      ],
    });
    expect(problems(edited(model, everyDiagram(model, 'right')))).toBe(0);
  });

  it('runs the way that leaves the fewest problems where the call names none', () => {
    const model = ownModel();
    for (const { id } of model.diagrams) {
      const laid = (direction?: 'right' | 'down'): number =>
        problems(
          edited(model, [{ op: 'lay_out_diagram', diagram: id, direction }]),
        ) - problems(model);
      expect(laid()).toBeLessThanOrEqual(Math.min(laid('right'), laid('down')));
    }
  });

  it('draws a curve as long as the drawing and level across it, and keeps every flow crossing it', () => {
    const rows = [0, 1, 2, 3];
    const model = modelWith({
      elements: [
        curveBoundary('tb-curve', [
          { x: 400, y: 0 },
          { x: 420, y: 300 },
        ]),
        ...rows.map((row) => boxAt(`el-left-${String(row)}`, 100, row * 70)),
        ...rows.map((row) =>
          boxAt(`el-right-${String(row)}`, 600, 500 + row * 70),
        ),
        ...rows.map((row) =>
          flowFrom(
            `el-f-${String(row)}`,
            `el-left-${String(row)}`,
            `el-right-${String(row)}`,
          ),
        ),
      ],
    });
    const seen = {
      ...model,
      diagrams: edited(model, [
        {
          op: 'set_boundary_shape',
          element: 'tb-curve',
          shape: {
            kind: 'curve',
            waypoints: [
              { x: 400, y: -50 },
              { x: 420, y: 900 },
            ],
          },
        },
      ]).diagrams,
    };
    const after = edited(seen, everyDiagram(seen, 'right'));
    const heights = after.diagrams[0].placements.flatMap((placement) =>
      'position' in placement && 'size' in placement
        ? [placement.position.y, placement.position.y + placement.size.height]
        : [],
    );
    const along = curveOn(after).map(({ y }) => y);
    expect(problems(after)).toBe(0);
    expect(crossing(seen).size).toBe(rows.length);
    expect(crossing(after)).toEqual(crossing(seen));
    expect(Math.min(...along)).toBeLessThan(Math.min(...heights));
    expect(Math.max(...along)).toBeGreaterThan(Math.max(...heights));
    expect(Math.max(...along)).toBeLessThan(900);
    expect(edited(after, everyDiagram(after, 'right'))).toEqual(after);
  });

  it.each([
    [
      'a slanted curve',
      modelWith({
        elements: [
          curveBoundary('tb-curve', [
            { x: 0, y: 0 },
            { x: 476, y: 159 },
          ]),
          boxAt('el-0', 20, 60),
          boxAt('el-1', 270, 60),
          boxAt('el-2', 520, 60),
          flowFrom('el-f1', 'el-0', 'el-1'),
          flowFrom('el-f2', 'el-0', 'el-2'),
          flowFrom('el-f3', 'el-1', 'el-2'),
        ],
      }),
      {},
    ],
    [
      'an element taken across a curve into a boundary',
      rowsOf(
        [60],
        [60, 260],
        [
          [0, 1],
          [1, 2],
        ],
        zone('tb-zone', 0, 0),
        upright(-50, 350),
      ),
      { contain: [{ boundary: 'tb-zone', elements: ['el-1'] }] },
    ],
    [
      'a curve through a boundary with flows from outside',
      rowsOf(
        [0, 150, 300],
        [0, 150, 300],
        [
          [0, 4],
          [1, 3],
          [2, 3],
          [5, 1],
          [4, 2],
        ],
        {
          ...zone('tb-zone', 0, -50),
          shape: {
            kind: 'box',
            position: { x: 0, y: -50 },
            size: { width: 800, height: 300 },
          },
        },
        upright(-100, 500),
      ),
      {},
    ],
  ])('changes nothing a second time with %s', (_name, model, asked) => {
    const edit: EditInput = {
      op: 'lay_out_diagram',
      diagram: 'd',
      ...asked,
    };
    const after = edited(model, [edit]);
    expect(edited(after, [edit])).toEqual(after);
  });

  it('draws a short curve on past a flow that would no longer cross it', () => {
    const model = rowsOf(
      [0, 200, 400],
      [0, 200],
      [
        [0, 2],
        [0, 3],
        [0, 4],
        [1, 2],
        [2, 4],
        [3, 4],
      ],
      upright(0, 300),
    );
    const before = crossing(model);
    const after = crossing(edited(model, everyDiagram(model)));
    expect(before.size).toBeGreaterThan(0);
    expect([...before].filter((flow) => !after.has(flow))).toEqual([]);
  });

  it('keeps a flow out of a boundary that holds neither of its ends', () => {
    const model = rowsOf(
      [0, 600],
      [300],
      [
        [0, 1],
        [0, 2],
      ],
      {
        ...zone('tb-zone', 550, 200),
        shape: {
          kind: 'box',
          position: { x: 550, y: 200 },
          size: { width: 250, height: 250 },
        },
      },
    );
    expect(crossing(edited(model, everyDiagram(model)))).toEqual(
      new Set(['el-f-0-2']),
    );
  });

  it('lays a long chain out down the page rather than as a strip, unless told which way', () => {
    const model = rowsOf(
      [0, 100, 200, 300],
      [],
      [
        [0, 1],
        [1, 2],
        [2, 3],
      ],
    );
    expect(rowsIn(edited(model, everyDiagram(model)))).toBe(4);
    expect(rowsIn(edited(model, everyDiagram(model, 'right')))).toBe(1);
  });

  it('gives a diagram of more than a hundred elements one layout, its curve left alone', () => {
    const rows = Array.from({ length: 40 }, (_, at) => at * 100);
    const model = rowsOf(
      rows,
      rows,
      rows.map((_, at) => [at, 40 + ((at * 7) % 40)] as const),
      upright(0, 300),
    );
    expect(curveOn(edited(model, everyDiagram(model)))).toEqual(curveOn(model));
  });
});

describe('the elements lay_out_diagram moves', () => {
  it('keeps a pinned element and every element left out of `elements` where it was', () => {
    const after = edited(editableModel, [
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        elements: ['element-customer', 'element-api'],
        pinned: ['element-api'],
      },
    ]);
    const moved = editableModel.diagrams[0].placements
      .filter((placement) => !('waypoints' in placement))
      .map(({ element }) => element)
      .filter(
        (id) => nodePlacements(after, id) !== nodePlacements(editableModel, id),
      );
    expect(moved).toEqual(['element-customer']);
  });

  it.each<[string, EditInput, string]>([
    [
      'a diagram the model does not hold',
      { op: 'lay_out_diagram', diagram: 'diagram-ghost' },
      'UnknownDiagram',
    ],
    [
      'an id the model does not hold',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        pinned: ['element-ghost'],
      },
      'UnknownElement',
    ],
    [
      'an element the diagram does not draw',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-empty',
        elements: ['element-api'],
      },
      'ElementNotOnDiagram',
    ],
    [
      'a flow, which has no box to move',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        elements: ['element-order-flow'],
      },
      'NotBoxElement',
    ],
    [
      'a boundary to hold something that is no boundary',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        contain: [{ boundary: 'element-api', elements: ['element-customer'] }],
      },
      'NotTrustBoundaryElement',
    ],
    [
      'a boundary to hold something drawn as a curve, which has no inside',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        contain: [
          {
            boundary: 'element-billing-zone',
            elements: ['element-customer'],
          },
        ],
      },
      'NotBoxElement',
    ],
    [
      'an element to go inside that is pinned where it is',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        pinned: ['element-customer'],
        contain: [
          { boundary: 'element-perimeter', elements: ['element-customer'] },
        ],
      },
      'NotContained',
    ],
    [
      'a boundary to hold itself',
      {
        op: 'lay_out_diagram',
        diagram: 'diagram-main',
        contain: [
          { boundary: 'element-perimeter', elements: ['element-perimeter'] },
        ],
      },
      'NotContained',
    ],
  ])('refuses %s', (_case, edit, tag) => {
    const outcome = applyBatch(editableModel, [edit]);
    expect(
      Result.isFailure(outcome) ? outcome.failure.failure._tag : undefined,
    ).toBe(tag);
  });

  it('refuses an empty list of elements or pinned elements, and an unknown direction', () => {
    for (const named of [
      { elements: [] },
      { pinned: [] },
      { contain: [] },
      { contain: [{ boundary: 'element-perimeter', elements: [] }] },
      { direction: 'left' },
    ]) {
      expect(
        modelEditSchema.safeParse({
          op: 'lay_out_diagram',
          diagram: 'diagram-main',
          ...named,
        }).success,
      ).toBe(false);
    }
  });
});

const node = (kind: 'actor' | 'process' | 'store', id: string): EditInput => ({
  op: 'add_element',
  diagram: 'drawn',
  element: { kind, id, name: id, placement: 'auto' },
});
const boundary = (id: string): EditInput => ({
  op: 'add_element',
  diagram: 'drawn',
  element: { kind: 'trust-boundary', id, name: id, shape: 'auto' },
});
const flow = (id: string, source: string, target: string): EditInput => ({
  op: 'add_element',
  diagram: 'drawn',
  element: {
    kind: 'flow',
    id,
    name: id,
    source: { kind: 'attached', element: source },
    target: { kind: 'attached', element: target },
  },
});
const heldOn = (model: Model): Map<string, string[]> =>
  new Map(
    model.diagrams
      .filter(({ id }) => id === 'drawn')
      .flatMap((diagram) => boundaryReachOn(diagram, model))
      .map(({ boundary: id, holds }) => [
        id,
        holds.filter((held) =>
          ['customer', 'api', 'worker', 'orders'].includes(held),
        ),
      ]),
  );

const drawn = (contain: readonly EditInput[]): Model =>
  edited(editableModel, [
    { op: 'add_diagram', diagram: 'drawn', title: 'Drawn' },
    node('actor', 'customer'),
    boundary('network'),
    node('process', 'api'),
    node('process', 'worker'),
    boundary('data'),
    node('store', 'orders'),
    flow('places', 'customer', 'api'),
    flow('queues', 'api', 'worker'),
    flow('stores', 'worker', 'orders'),
    ...contain,
  ]);

describe('lay_out_diagram told what each boundary is to hold', () => {
  const layOut: EditInput = {
    op: 'lay_out_diagram',
    diagram: 'drawn',
    contain: [
      { boundary: 'network', elements: ['api', 'worker', 'data'] },
      { boundary: 'data', elements: ['orders'] },
    ],
  };
  it('draws a diagram with nested boundaries from no coordinate at all', () => {
    const before = drawn([]);
    expect(heldOn(before)).toEqual(
      new Map([
        ['network', []],
        ['data', []],
      ]),
    );
    const after = drawn([layOut]);
    expect(heldOn(after)).toEqual(
      new Map([
        ['network', ['api', 'worker', 'orders']],
        ['data', ['orders']],
      ]),
    );
    expect(drawingChecks(after).overlapping).toEqual([]);
    expect(edited(after, [layOut])).toBe(after);
  });

  it('leaves an element added later out of every boundary the call names it for none of', () => {
    const after = edited(drawn([layOut]), [
      node('process', 'visitor'),
      node('store', 'log'),
      { op: 'lay_out_diagram', diagram: 'drawn' },
    ]);
    const held = [...after.diagrams]
      .filter(({ id }) => id === 'drawn')
      .flatMap((diagram) => boundaryReachOn(diagram, after))
      .flatMap(({ holds }) => holds);
    expect(held).toContain('api');
    expect(held).not.toContain('visitor');
    expect(held).not.toContain('log');
  });

  it('gives each "auto" node a place of its own, past a boundary drawn over the grid', () => {
    const after = edited(drawn([]), [
      {
        op: 'set_boundary_shape',
        element: 'network',
        diagram: 'drawn',
        shape: {
          kind: 'box',
          position: { x: 25, y: 25 },
          size: { width: 1100, height: 900 },
        },
      },
      node('process', 'n1'),
      node('process', 'n2'),
      node('process', 'n3'),
    ]);
    const added = new Set(['n1', 'n2', 'n3']);
    expect(
      drawingChecks(after).overlapping.filter(
        ({ first, second }) => added.has(first) || added.has(second),
      ),
    ).toEqual([]);
    expect(
      after.diagrams
        .flatMap((diagram) => boundaryReachOn(diagram, after))
        .flatMap(({ holds }) => holds)
        .filter((id) => added.has(id)),
    ).toEqual([]);
  });

  it.each<readonly [string, EditInput, EditInput]>([
    [
      'a node where a boundary covers the grid',
      {
        op: 'set_boundary_shape',
        element: 'network',
        diagram: 'drawn',
        shape: {
          kind: 'box',
          position: { x: 0, y: 0 },
          size: { width: 1_000_000, height: 1_000_000 },
        },
      },
      node('process', 'late'),
    ],
    [
      'a boundary where an element is drawn at the top limit',
      {
        op: 'move_element',
        element: 'api',
        diagram: 'drawn',
        offset: { x: 0, y: -1_000_000 },
      },
      boundary('late'),
    ],
  ])(
    'refuses an "auto" place past the limits of a file for %s',
    (_what, first, second) => {
      const outcome = applyBatch(edited(drawn([]), [first]), [second]);
      expect(
        Result.isFailure(outcome) ? outcome.failure.failure._tag : 'accepted',
      ).toBe('PastLimits');
    },
  );

  it('changes the drawing alone, and records no containment the call did not', () => {
    const after = drawn([layOut]);
    expect(after.elements).toEqual(drawn([]).elements);
  });

  it('draws an existing boundary placed "auto" on another diagram as an empty box above it', () => {
    const after = edited(drawn([layOut]), [
      {
        op: 'place_element',
        element: 'element-perimeter',
        diagram: 'drawn',
        placement: 'auto',
      },
    ]);
    expect(heldOn(after).get('element-perimeter')).toEqual([]);
  });
});

const boxesBut = (model: Model, added: string) =>
  model.diagrams[0].placements.filter(
    (placement) => !('waypoints' in placement) && placement.element !== added,
  );

describe('a layout of the elements just added to a drawing', () => {
  const [diagram] = ownModel().diagrams;
  const before = edited(ownModel(), everyDiagram(ownModel(), 'right'));
  const added: EditInput[] = [
    {
      op: 'add_element',
      diagram: diagram.id,
      element: {
        id: 'new-cache',
        kind: 'store',
        name: 'Cache',
        placement: 'auto',
      },
    },
    {
      op: 'add_element',
      diagram: diagram.id,
      element: {
        id: 'new-flow',
        kind: 'flow',
        name: 'Caches the model',
        source: { kind: 'attached', element: 'el-read' },
        target: { kind: 'attached', element: 'new-cache' },
      },
    },
  ];
  const layout: EditInput = {
    op: 'lay_out_diagram',
    diagram: diagram.id,
    elements: ['new-cache'],
  };
  const after = edited(before, [...added, layout]);
  const flowsChanged = (from: Model): string[] =>
    after.diagrams[0].placements
      .filter(
        (placement) =>
          'waypoints' in placement &&
          JSON.stringify(placement) !==
            JSON.stringify(nodePlacements(from, placement.element)),
      )
      .map(({ element }) => element);

  it('routes the new flow and those it pushes aside, and keeps every other flow and box', () => {
    expect(flowsChanged(before)).toEqual(['fl-open', 'new-flow']);
    expect(boxesBut(after, 'new-cache')).toEqual(boxesBut(before, 'new-cache'));
    expect(slantedSegments(after)).toEqual([]);
  });

  it('changes nothing a second time', () => {
    expect(edited(after, [layout])).toEqual(after);
  });

  it('leaves no slant where a flow it routes gives up its place on a shared side', () => {
    const next = edited(before, [
      {
        op: 'move_element',
        element: 'el-diagram',
        offset: { x: -300, y: 0 },
      },
      { op: 'lay_out_diagram', diagram: diagram.id, elements: ['el-diagram'] },
    ]);
    expect(slantedSegments(before)).toEqual([]);
    expect(slantedSegments(next)).toEqual([]);
  });

  const size = { width: 120, height: 60 };
  const crowded = [
    boxAt('first', 0, 20, 'store', size),
    boxAt('second', 300, 40, 'store', size),
    boxAt('third', 40, 180, 'store', size),
    boxAt('fourth', 360, 220, 'store', size),
    flowFrom('one', 'second', 'third'),
    flowFrom('two', 'fourth', 'first'),
    flowFrom('three', 'third', 'fourth'),
    flowFrom('four', 'second', 'fourth'),
  ];

  it.each([
    [
      'a note behind the drawing',
      {
        ...boxAt('note', -60, -60, 'text', { width: 640, height: 460 }),
        kind: 'text' as const,
        text: 'Behind it all',
      },
    ],
    [
      'a box over one of its ends',
      boxAt('over', 60, 40, 'store', { width: 120, height: 60 }),
    ],
  ])('changes nothing a second time over %s', (_name, extra) => {
    const routed = edited(modelWith({ elements: [extra, ...crowded] }), [
      { op: 'route_flows', diagram: 'd' },
    ]);
    const again: EditInput = {
      op: 'lay_out_diagram',
      diagram: 'd',
      elements: ['first'],
    };
    const once = edited(routed, [again]);
    expect(edited(once, [again])).toEqual(once);
  });

  it('routes a flow of a named element that runs through a box', () => {
    const through = modelWith({
      elements: [
        boxAt('here', 0, 0),
        boxAt('between', 250, 0),
        boxAt('there', 500, 0),
        flowFrom('straight', 'here', 'there'),
      ],
    });
    const next = edited(through, [
      { op: 'lay_out_diagram', diagram: 'd', elements: ['here'] },
    ]);
    expect(drawingChecks(through).crossed).toHaveLength(1);
    expect(drawingChecks(next).crossed).toEqual([]);
  });

  it.each<EditInput>([
    { op: 'lay_out_diagram', diagram: 'd', elements: ['aa'], pinned: ['aa'] },
    { op: 'route_flows', diagram: 'd' },
  ])('takes a flow round a box over part of its end, by $op', (edit) => {
    const covered = modelWith({
      elements: [
        boxAt('aa', 0, 0, 'store', size),
        boxAt('over', 115, 0, 'store', size),
        boxAt('bb', 500, 0, 'store', size),
        flowFrom('through', 'aa', 'bb'),
      ],
    });
    const next = edited(covered, [edit]);
    expect(drawingChecks(covered).crossed).toHaveLength(1);
    expect(drawingChecks(next).crossed).toEqual([]);
    expect(edited(next, [edit])).toEqual(next);
  });

  const byHand = modelWith({
    elements: [
      boxAt('one', 0, 60),
      boxAt('two', 900, 100),
      {
        ...boxAt('zone', 360, 0),
        kind: 'trust-boundary',
        shape: {
          kind: 'box',
          position: { x: 360, y: 0 },
          size: { width: 300, height: 240 },
        },
      },
      boxAt('three', 0, 600),
      flowFrom('slanted', 'one', 'two'),
    ],
  });

  it('leaves a flow somebody drew at a slant as it was, where nothing it moves is near', () => {
    const next = edited(byHand, [
      { op: 'lay_out_diagram', diagram: 'd', elements: ['three'] },
    ]);
    expect(nodePlacements(next, 'slanted')).toEqual(
      nodePlacements(byHand, 'slanted'),
    );
  });

  it('routes a flow around a box it moved into the way', () => {
    const next = edited(byHand, [
      {
        op: 'lay_out_diagram',
        diagram: 'd',
        elements: ['three'],
        contain: [{ boundary: 'zone', elements: ['three'] }],
      },
    ]);
    expect(nodePlacements(next, 'slanted')).not.toEqual(
      nodePlacements(byHand, 'slanted'),
    );
    expect(drawingChecks(next).crossed).toEqual([]);
    expect(slantedSegments(next)).toEqual([]);
  });
});
