import {
  drawnElements,
  geometryLimits,
  setElementBoxes,
  type ElementBox,
  type ElementId,
  type Model,
} from '@saerskriven/model';
import {
  attached,
  boxAt,
  curveBoundary,
  elementId,
  flowBetween,
  flowFrom,
  modelWith,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import {
  placeElements,
  placementBudget,
  placementWork,
  type PlacementOptions,
} from './element-placement.js';
import { sortedBy } from './sorted.js';
import { gridSpacing } from './tokens.js';

const kinds = ['actor', 'process', 'store'] as const;

const boxBoundary = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
) => ({
  kind: 'trust-boundary',
  id,
  name: `Boundary ${id}`,
  description: '',
  outOfScope: false,
  reasonOutOfScope: '',
  shape: { kind: 'box', position: { x, y }, size: { width, height } },
});

const randomly = (seed: number): (() => number) => {
  let drawn = seed;
  return () => {
    drawn = (drawn * 1_103_515_245 + 12_345) % 2_147_483_648;
    return drawn / 2_147_483_648;
  };
};

const tangle = (
  count: number,
  flows: number,
  seed: number,
  boundaries: boolean,
): Model => {
  const next = randomly(seed);
  const inside = boundaries ? Math.floor(count / 3) : 0;
  const nodes = Array.from({ length: count }, (_, index) =>
    boxAt(
      `el-n${String(index)}`,
      index < inside
        ? 40 + (index % 4) * 200 + Math.round(next() * 20)
        : Math.round(next() * 2400),
      index < inside
        ? 80 + Math.floor(index / 4) * 140 + Math.round(next() * 20)
        : 1400 + Math.round(next() * 1600),
      kinds[index % kinds.length],
      {
        width: 60 + Math.round(next() * 120),
        height: 40 + Math.round(next() * 60),
      },
    ),
  );
  const joined = Array.from({ length: flows }, (_, index) => {
    const source = Math.floor(next() * count);
    const picked = Math.floor(next() * count);
    return flowFrom(
      `el-f${String(index).padStart(4, '0')}`,
      nodes[source].id,
      nodes[picked === source ? (source + 1) % count : picked].id,
    );
  });
  const rows = Math.ceil(inside / 4);
  return modelWith({
    elements: [
      ...(boundaries
        ? [
            boxBoundary('tb-outer', 0, 0, 860, rows * 140 + 140),
            boxBoundary('tb-inner', 20, 60, 420, 300),
          ]
        : []),
      ...nodes,
      ...joined,
    ],
  });
};

const placed = (model: Model, options: PlacementOptions = {}): Model =>
  Result.getOrThrow(
    setElementBoxes(
      model,
      model.diagrams[0].id,
      placeElements(model.diagrams[0], model, options),
    ),
  );

const drawing = (
  elements: readonly unknown[],
): [Model['diagrams'][number], Model] => {
  const model = modelWith({ elements });
  return [model.diagrams[0], model];
};

const height = (
  boxes: ReadonlyMap<ElementId, ElementBox>,
  id: string,
): number => centreOf(boxes.get(elementId(id)))?.y ?? Number.NaN;

const placedWith = (
  model: Model,
  boxes: ReadonlyMap<ElementId, ElementBox>,
): Model =>
  Result.getOrThrow(setElementBoxes(model, model.diagrams[0].id, boxes));

const boxesOf = (model: Model): Map<string, ElementBox> =>
  new Map(
    drawnElements(model, model.diagrams[0]).flatMap(
      (drawn): (readonly [string, ElementBox])[] => {
        if (drawn.kind === 'flow') {
          return [];
        }
        if (drawn.kind === 'trust-boundary') {
          return drawn.shape.kind === 'box' ? [[drawn.id, drawn.shape]] : [];
        }
        return [[drawn.id, { position: drawn.position, size: drawn.size }]];
      },
    ),
  );

const nodeKinds = new Set(['actor', 'process', 'store', 'text']);

const nodeIds = (model: Model): string[] =>
  drawnElements(model, model.diagrams[0]).flatMap((drawn) =>
    nodeKinds.has(drawn.kind) ? [drawn.id] : [],
  );

const overlapping = (one: ElementBox, other: ElementBox): boolean =>
  one.position.x < other.position.x + other.size.width &&
  other.position.x < one.position.x + one.size.width &&
  one.position.y < other.position.y + other.size.height &&
  other.position.y < one.position.y + one.size.height;

const within = (outer: ElementBox, inner: ElementBox): boolean =>
  inner.position.x >= outer.position.x &&
  inner.position.y >= outer.position.y &&
  inner.position.x + inner.size.width <= outer.position.x + outer.size.width &&
  inner.position.y + inner.size.height <= outer.position.y + outer.size.height;

const overlaps = (model: Model, ids = nodeIds(model)): string[] => {
  const boxes = boxesOf(model);
  return ids.flatMap((id, index) =>
    ids
      .slice(index + 1)
      .filter((other) => {
        const one = boxes.get(id);
        const two = boxes.get(other);
        return one !== undefined && two !== undefined && overlapping(one, two);
      })
      .map((other) => `${id} ${other}`),
  );
};

const holders = (model: Model): Map<string, string[]> => {
  const boxes = boxesOf(model);
  const boundaries = [...boxes].filter(([id]) => id.startsWith('tb-'));
  return new Map(
    [...boxes.keys()].map((id) => [
      id,
      boundaries
        .filter(
          ([boundary, box]) =>
            boundary !== id &&
            within(box, boxes.get(id) ?? box) &&
            !within(boxes.get(id) ?? box, box),
        )
        .map(([boundary]) => boundary),
    ]),
  );
};

const sorted = (items: Iterable<string>): string[] => {
  const copy = [...items];
  copy.sort();
  return copy;
};

const onGrid = (value: number): boolean => value % gridSpacing === 0;

const numbered = (index: number): string => String(index).padStart(2, '0');

const chain = modelWith({
  elements: [
    boxAt('el-c', 900, 40, 'store'),
    boxAt('el-a', 0, 400),
    boxAt('el-b', 300, 0, 'process', { width: 100, height: 100 }),
    flowFrom('el-ab', 'el-a', 'el-b'),
    flowFrom('el-bc', 'el-b', 'el-c'),
  ],
});

const centreOf = (box: ElementBox | undefined) =>
  box === undefined
    ? undefined
    : {
        x: box.position.x + box.size.width / 2,
        y: box.position.y + box.size.height / 2,
      };

const loose = (id: string, source: unknown, target: unknown) => ({
  ...flowBetween(source, target, []),
  id,
  name: id,
});

const freeAt = (x: number, y: number) => ({
  kind: 'free',
  position: { x, y },
});

const holdsPoint = (
  box: ElementBox | undefined,
  point: { readonly x: number; readonly y: number },
): boolean =>
  box !== undefined &&
  point.x >= box.position.x &&
  point.x <= box.position.x + box.size.width &&
  point.y >= box.position.y &&
  point.y <= box.position.y + box.size.height;

describe('placeElements', () => {
  it('lays a chain of flows out in layers along the direction given', () => {
    const right = placeElements(chain.diagrams[0], chain);
    const [a, b, c] = ['el-a', 'el-b', 'el-c'].map((id) =>
      right.get(elementId(id)),
    );
    expect(a && b && c).toBeDefined();
    expect(a?.position.x).toBeLessThan(b?.position.x ?? 0);
    expect(b?.position.x).toBeLessThan(c?.position.x ?? 0);
    expect(centreOf(a)?.y).toBe(centreOf(c)?.y);
    const down = placeElements(chain.diagrams[0], chain, { direction: 'down' });
    const [top, middle, bottom] = ['el-a', 'el-b', 'el-c'].map(
      (id) => down.get(elementId(id))?.position.y ?? 0,
    );
    expect(top).toBeLessThan(middle);
    expect(middle).toBeLessThan(bottom);
  });

  it.each([
    ['right', 'x'],
    ['down', 'y'],
  ] as const)(
    'puts what a flow from outside a boundary reaches at its start and what one leaves at its end, laying out %s',
    (direction, along) => {
      const model = modelWith({
        elements: [
          boxBoundary('tb-zone', 0, 0, 900, 500),
          ...['el-in', 'el-a', 'el-b', 'el-c', 'el-out', 'el-idle'].map(
            (id, index) =>
              boxAt(id, 40 + (index % 3) * 200, 80 + index * 60, 'process', {
                width: 100,
                height: 50,
              }),
          ),
          boxAt('el-user', 1200, 100),
          flowFrom('fl-in', 'el-user', 'el-in'),
          flowFrom('fl-a', 'el-a', 'el-b'),
          flowFrom('fl-b', 'el-b', 'el-c'),
          flowFrom('fl-out', 'el-out', 'el-user'),
        ],
      });
      const boxes = boxesOf(placed(model, { direction }));
      const at = (id: string): number =>
        Result.getOrThrow(Result.fromNullishOr(boxes.get(id), () => id))
          .position[along];
      expect(at('el-in')).toBe(at('el-a'));
      expect(at('el-out')).toBe(at('el-c'));
      expect(at('el-idle')).toBeGreaterThanOrEqual(at('el-a'));
      expect(at('el-a')).toBeLessThan(at('el-c'));
    },
  );

  it('keeps what leaves a boundary last, with no empty layer before it, where elements with no flow open a layer', () => {
    const leaving = ['el-b1', 'el-b2', 'el-b3', 'el-b4', 'el-b5'];
    const idle = ['el-i1', 'el-i2', 'el-i3', 'el-i4', 'el-i5'];
    const model = modelWith({
      elements: [
        boxBoundary('tb-zone', 0, 0, 1200, 900),
        ...['el-a', ...leaving, ...idle].map((id, index) =>
          boxAt(id, 40 + (index % 4) * 200, 80 + index * 60, 'process', {
            width: 100,
            height: 50,
          }),
        ),
        boxAt('el-user', 1500, 100),
        ...leaving.flatMap((id) => [
          flowFrom(`fl-to-${id}`, 'el-a', id, ''),
          flowFrom(`fl-from-${id}`, id, 'el-user', ''),
        ]),
      ],
    });
    const boxes = boxesOf(placed(model));
    const columnOf = (id: string): number =>
      Result.getOrThrow(Result.fromNullishOr(boxes.get(id), () => id)).position
        .x;
    const columns = sortedBy(
      [...new Set(['el-a', ...leaving, ...idle].map(columnOf))],
      (one, other) => one - other,
    );
    expect(new Set(leaving.map(columnOf))).toEqual(
      new Set([columns[columns.length - 1]]),
    );
    expect(
      columns.slice(1).map((column, index) => column - columns[index]),
    ).toEqual(columns.slice(1).map(() => 200));
  });

  it('keeps each element its size and puts it on the studio grid, where the elements were', () => {
    const boxes = placeElements(chain.diagrams[0], chain);
    for (const [id, box] of boxes) {
      const held = boxesOf(chain).get(id);
      expect(box.size).toEqual(held?.size);
      expect(onGrid(box.position.x) && onGrid(box.position.y)).toBe(true);
    }
    expect(
      Math.min(...[...boxes.values()].map(({ position }) => position.x)),
    ).toBe(0);
    expect(
      Math.min(...[...boxes.values()].map(({ position }) => position.y)),
    ).toBe(0);
  });

  describe.each([
    ['fifty overlapping boxes with eighty flows', tangle(50, 80, 3, false)],
    [
      'sixty boxes with ninety flows, a third of them in nested boundaries',
      tangle(60, 90, 5, true),
    ],
  ])('on %s', (_name, model) => {
    const after = placed(model);

    it('leaves no two boxes overlapping', () => {
      expect(overlaps(model).length).toBeGreaterThan(0);
      expect(overlaps(after)).toEqual([]);
    });

    it('keeps every element inside the boundaries it was in, and outside the others', () => {
      expect(holders(after)).toEqual(holders(model));
    });

    it('gives the same boxes every time and moves nothing when run again', () => {
      expect(placeElements(model.diagrams[0], model)).toEqual(
        placeElements(model.diagrams[0], model),
      );
      expect(placed(after)).toBe(after);
    });
  });

  it('grows each boundary to hold what it holds, with its name above it', () => {
    const model = tangle(60, 90, 5, true);
    const after = boxesOf(placed(model));
    const outer = after.get('tb-outer');
    const inner = after.get('tb-inner');
    expect(outer && inner && within(outer, inner)).toBe(true);
    const headroom = [...holders(placed(model))].flatMap(([id, holds]) =>
      holds.map(
        (holder) =>
          (after.get(id)?.position.y ?? 0) -
          (after.get(holder)?.position.y ?? 0),
      ),
    );
    expect(headroom.length).toBeGreaterThan(0);
    expect(Math.min(...headroom)).toBeGreaterThan(gridSpacing);
  });

  it('keeps a pinned element where it is, and its boundary where it starts, grown to fit', () => {
    const model = tangle(60, 90, 5, true);
    const after = boxesOf(
      placed(model, { pinned: new Set([elementId('el-n5')]) }),
    );
    const before = boxesOf(model);
    expect(after.get('el-n5')).toEqual(before.get('el-n5'));
    expect(after.get('tb-outer')?.position).toEqual(
      before.get('tb-outer')?.position,
    );
    const outer = after.get('tb-outer');
    const held = before.get('tb-outer');
    expect(outer && held && outer.size.width >= held.size.width).toBe(true);
    expect(
      holders(placed(model, { pinned: new Set([elementId('el-n5')]) })),
    ).toEqual(holders(model));
    expect(
      overlaps(placed(model, { pinned: new Set([elementId('el-n5')]) })),
    ).toEqual([]);
  });

  it('moves only the elements named, clear of those it leaves', () => {
    const model = tangle(50, 80, 3, false);
    const named = new Set(
      ['el-n1', 'el-n2', 'el-n3', 'el-n4'].map((id) => elementId(id)),
    );
    const boxes = placeElements(model.diagrams[0], model, { elements: named });
    expect(sorted(boxes.keys())).toEqual(sorted(named));
    const after = placed(model, { elements: named });
    const before = new Set(overlaps(model));
    expect(
      overlaps(after).filter(
        (pair) =>
          !before.has(pair) &&
          pair.split(' ').some((id) => named.has(elementId(id))),
      ),
    ).toEqual([]);
  });

  it.each([
    ['the boundary and that box are pinned', ['tb-b', 'el-p'], undefined],
    [
      'only what the boundary holds is named',
      undefined,
      ['el-n1', 'el-n2', 'el-n3'],
    ],
    ['the boundary may grow, holding a free end', ['el-p'], undefined],
  ])(
    'keeps moved boxes off a box that stays across their boundary’s edge, where %s',
    (_name, pinned, elements) => {
      const model = modelWith({
        elements: [
          boxBoundary('tb-b', 0, 0, 1400, 600),
          boxAt('el-n1', 50, 100, 'process'),
          boxAt('el-n2', 50, 250, 'process'),
          boxAt('el-n3', 50, 400, 'process'),
          boxAt('el-p', 250, 80, 'store', { width: 1400, height: 150 }),
          flowFrom('el-f1', 'el-n1', 'el-n2'),
          flowFrom('el-f2', 'el-n2', 'el-n3'),
          loose('el-loose', attached('el-n3'), freeAt(1300, 550)),
        ],
      });
      const options = {
        ...(pinned === undefined
          ? {}
          : { pinned: new Set(pinned.map((id) => elementId(id))) }),
        ...(elements === undefined
          ? {}
          : { elements: new Set(elements.map((id) => elementId(id))) }),
      };
      const boxes = placeElements(model.diagrams[0], model, options);
      const after = placedWith(model, boxes);
      expect(boxes.has(elementId('el-n2'))).toBe(true);
      expect(overlaps(after)).toEqual([]);
      expect(holders(after)).toEqual(holders(model));
    },
  );

  it.each([
    ['before', false],
    ['after', true],
  ])(
    'keeps what each boundary holds where one that grows comes %s a neighbour too large to lay out',
    (_name, largeFirst) => {
      const growing = [
        boxBoundary('tb-g', 0, 0, 1200, 400),
        boxAt('el-pin', 50, 100, 'process', { width: 100, height: 60 }),
        ...Array.from({ length: 30 }, (_, index) =>
          boxAt(
            `el-a${numbered(index)}`,
            200 + (index % 5) * 180,
            100 + Math.floor(index / 5) * 40,
            'process',
            { width: 100, height: 30 },
          ),
        ),
      ];
      const large = [
        boxBoundary('tb-c', 1500, 0, 1_000_000, 3000),
        boxAt('el-c1', 1600, 200, 'store', { width: 499_600, height: 100 }),
        boxAt('el-c2', 501_300, 200, 'store', { width: 499_600, height: 100 }),
        flowFrom('el-fc', 'el-c1', 'el-c2'),
      ];
      const model = modelWith({
        elements: [
          ...(largeFirst ? [...large, ...growing] : [...growing, ...large]),
          boxAt('el-t1', 0, 4000),
          boxAt('el-t2', 50, 4020),
          flowFrom('el-ft', 'el-t1', 'el-t2'),
          ...Array.from({ length: 29 }, (_, index) =>
            flowFrom(
              `el-f${numbered(index)}`,
              `el-a${numbered(index)}`,
              `el-a${numbered(index + 1)}`,
            ),
          ),
        ],
      });
      const options = { pinned: new Set([elementId('el-pin')]) };
      const boxes = placeElements(model.diagrams[0], model, options);
      const after = placedWith(model, boxes);
      const drawn = boxesOf(after);
      const nowhere = {
        position: { x: 0, y: 0 },
        size: { width: 0, height: 0 },
      };
      expect(sorted(boxes.keys())).toEqual(['el-t1', 'el-t2']);
      expect(holders(after)).toEqual(holders(model));
      expect(overlaps(after)).toEqual([]);
      expect(
        overlapping(drawn.get('tb-g') ?? nowhere, drawn.get('tb-c') ?? nowhere),
      ).toBe(false);
      expect(placed(after, options)).toBe(after);
    },
  );

  it('keeps the elements on each side of a curve boundary on that side', () => {
    const model = modelWith({
      elements: [
        curveBoundary('tb-curve', [
          { x: 500, y: 0 },
          { x: 520, y: 300 },
          { x: 500, y: 600 },
        ]),
        boxAt('el-left-1', 100, 50),
        boxAt('el-left-2', 300, 400),
        boxAt('el-right-1', 600, 50),
        boxAt('el-right-2', 900, 500),
        flowFrom('el-f1', 'el-left-1', 'el-right-1'),
        flowFrom('el-f2', 'el-left-2', 'el-right-2'),
        flowFrom('el-f3', 'el-right-1', 'el-right-2'),
      ],
    });
    const boxes = placeElements(model.diagrams[0], model);
    expect(boxes.size).toBe(4);
    const sides = [...boxes].map(([id, box]) => [
      id,
      box.position.x + box.size.width < 500
        ? 'left'
        : box.position.x > 520
          ? 'right'
          : 'on the curve',
    ]);
    expect(sides).toEqual(
      [...boxes.keys()].map((id) => [
        id,
        id.startsWith('el-left') ? 'left' : 'right',
      ]),
    );
  });

  it('fits an element taken into a boundary beside those a curve keeps to one side', () => {
    const [diagram, model] = drawing([
      boxBoundary('tb-zone', 0, 0, 400, 500),
      curveBoundary('tb-curve', [
        { x: 240, y: -50 },
        { x: 240, y: 550 },
      ]),
      boxAt('el-0', 50, 60),
      boxAt('el-1', 50, 185),
      boxAt('el-2', 50, 310),
      boxAt('el-new', 600, 60),
    ]);
    const boxes = placeElements(diagram, model, {
      contain: new Map([
        [elementId('tb-zone'), new Set([elementId('el-new')])],
      ]),
    });
    const [zone, taken] = ['tb-zone', 'el-new'].map((id) =>
      boxes.get(elementId(id)),
    );
    expect(
      zone !== undefined && taken !== undefined && within(zone, taken),
    ).toBe(true);
  });

  it('draws the two sides of a curve level where a flow joins them', () => {
    const boxes = placeElements(
      ...drawing([
        curveBoundary('tb-curve', [
          { x: 500, y: 0 },
          { x: 500, y: 900 },
        ]),
        boxAt('el-left', 100, 100),
        boxAt('el-right', 700, 600),
        flowFrom('el-f', 'el-left', 'el-right'),
      ]),
    );
    expect(centreOf(boxes.get(elementId('el-right')))?.y).toBe(
      centreOf(boxes.get(elementId('el-left')))?.y,
    );
  });

  it('lays out both sides of a curve through a boundary a flow enters from outside', () => {
    const [diagram, model] = drawing([
      boxBoundary('tb-zone', 0, 0, 900, 500),
      curveBoundary('tb-curve', [
        { x: 450, y: -50 },
        { x: 450, y: 550 },
      ]),
      boxAt('el-a', 100, 100),
      boxAt('el-b', 650, 100),
      boxAt('el-out', 1200, 100),
      flowFrom('el-f', 'el-out', 'el-a'),
    ]);
    const after = placeElements(diagram, model);
    expect(placeElements(diagram, model, { after }).size).toBe(after.size);
  });

  it('orders what a boundary holds by what its flows lead to, once told where that is', () => {
    const [diagram, model] = drawing([
      boxBoundary('tb-zone', 0, 0, 300, 400),
      boxAt('el-in-1', 50, 60),
      boxAt('el-in-2', 50, 260),
      boxAt('el-out-1', 600, 0),
      boxAt('el-out-2', 600, 300),
      flowFrom('el-f1', 'el-in-1', 'el-out-2'),
      flowFrom('el-f2', 'el-in-2', 'el-out-1'),
    ]);
    const options = {
      pinned: new Set(['el-out-1', 'el-out-2'].map(elementId)),
    };
    const first = placeElements(diagram, model, options);
    const told = placeElements(diagram, model, { ...options, after: first });
    expect(height(first, 'el-in-1')).toBeLessThan(height(first, 'el-in-2'));
    expect(height(told, 'el-in-2')).toBeLessThan(height(told, 'el-in-1'));
  });

  it('keeps a boundary near a slanted curve, and what it holds, on its side, and moves nothing when run again', () => {
    const model = modelWith({
      elements: [
        curveBoundary('tb-curve', [
          { x: 0, y: 0 },
          { x: 1000, y: 1000 },
        ]),
        boxBoundary('tb-near', 1100, 100, 300, 200),
        boxAt('el-held', 1150, 160),
        boxAt('el-above', 300, 0),
        boxAt('el-below', 100, 700),
        flowFrom('el-f1', 'el-above', 'el-held'),
        flowFrom('el-f2', 'el-below', 'el-above'),
      ],
    });
    const after = placed(model);
    const boxes = boxesOf(after);
    const centre = (id: string) => centreOf(boxes.get(id));
    expect(
      ['tb-near', 'el-held', 'el-above', 'el-below'].map((id) => {
        const point = centre(id);
        return point === undefined ? undefined : point.y < point.x;
      }),
    ).toEqual([true, true, true, false]);
    expect(holders(after)).toEqual(holders(model));
    expect(placed(after)).toBe(after);
  });

  it('keeps the contents of boundaries that overlap without one holding the other', () => {
    const model = modelWith({
      elements: [
        boxBoundary('tb-one', 0, 0, 400, 300),
        boxBoundary('tb-two', 200, 100, 400, 300),
        boxAt('el-in-one', 20, 40),
        boxAt('el-in-two', 420, 300, 'actor', { width: 120, height: 60 }),
        boxAt('el-out', 1000, 1000),
        boxAt('el-out-2', 1010, 1010),
        flowFrom('el-f', 'el-in-one', 'el-out'),
      ],
    });
    const boxes = placeElements(model.diagrams[0], model);
    expect(sorted(boxes.keys())).toEqual(['el-out', 'el-out-2']);
  });

  it('counts its work against one budget, the same on every run', () => {
    const model = tangle(300, 300, 7, false);
    const { steps } = placementWork(model.diagrams[0], model);
    expect(steps).toBe(placementWork(model.diagrams[0], model).steps);
    expect(steps).toBeLessThanOrEqual(
      Math.min(
        placementBudget.ceiling,
        placementBudget.steps + placementBudget.perElement * 300,
      ),
    );
    const starved = placementWork(
      model.diagrams[0],
      model,
      {},
      {
        steps: 0,
        perElement: 0,
        ceiling: 0,
      },
    );
    expect(starved.steps).toBeLessThan(steps);
    expect(overlaps(placedWith(model, starved.boxes))).toEqual([]);
  });

  it('leaves the elements where they were when no clear place is found within the budget', () => {
    const model = modelWith({
      elements: [
        boxAt('el-wall', 0, 0, 'store', { width: 600, height: 200 }),
        boxAt('el-a', 20, 20),
        boxAt('el-b', 300, 20),
        flowFrom('el-ab', 'el-a', 'el-b'),
      ],
    });
    const options = { pinned: new Set([elementId('el-wall')]) };
    const found = placeElements(model.diagrams[0], model, options);
    expect(sorted(found.keys())).toEqual(['el-a', 'el-b']);
    expect(
      overlaps(placedWith(model, found)).filter((pair) =>
        pair.includes('el-wall'),
      ),
    ).toEqual([]);
    const { boxes } = placementWork(model.diagrams[0], model, options, {
      steps: 0,
      perElement: 0,
      ceiling: 0,
    });
    expect(boxes.size).toBe(0);
  });

  it('keeps every free end, and every end drawn away, in the box boundaries that held it and out of the others', () => {
    const inside = [
      { x: 400, y: 300 },
      { x: 450, y: 40 },
    ];
    const outside = { x: 900, y: 900 };
    const model = modelWith({
      elements: [
        boxBoundary('tb-b', 0, 0, 500, 400),
        boxAt('el-e', 50, 80, 'process'),
        boxAt('el-f', 2000, 2000, 'process'),
        loose('el-free', attached('el-e'), freeAt(400, 300)),
        loose('el-loose', freeAt(450, 40), freeAt(900, 900)),
        flowFrom('el-fe', 'el-f', 'el-e'),
      ],
    });
    const laidOut = placed(model);
    const after = boxesOf(laidOut);
    expect(inside.every((point) => holdsPoint(after.get('tb-b'), point))).toBe(
      true,
    );
    expect(holdsPoint(after.get('tb-b'), outside)).toBe(false);
    expect(holders(laidOut).get('el-e')).toEqual(['tb-b']);
    expect(placed(laidOut)).toBe(laidOut);
    const away = modelWith({
      diagrams: [
        {
          id: 'd',
          title: 'Diagram',
          elements: [
            boxBoundary('tb-b', 0, 0, 300, 200),
            boxAt('el-p', 20, 60, 'process'),
            ...Array.from({ length: 8 }, (_, index) =>
              boxAt(`el-x${String(index)}`, 150, 60 + index, 'process'),
            ),
            ...Array.from({ length: 7 }, (_, index) =>
              flowFrom(
                `el-c${String(index)}`,
                `el-x${String(index)}`,
                `el-x${String(index + 1)}`,
              ),
            ),
            loose('el-away', attached('el-p'), {
              kind: 'away',
              element: 'el-far',
              position: { x: 600, y: 120 },
            }),
          ],
        },
        {
          id: 'd-far',
          title: 'Far',
          elements: [boxAt('el-far', 0, 0, 'actor')],
        },
      ],
    });
    const kept = placeElements(away.diagrams[0], away, {
      pinned: new Set([elementId('el-p')]),
    });
    expect(
      holdsPoint(boxesOf(placedWith(away, kept)).get('tb-b'), {
        x: 600,
        y: 120,
      }),
    ).toBe(false);
  });

  it('keeps a boundary where it was rather than give any box a place or size past the geometry limits', () => {
    const model = modelWith({
      elements: [
        boxBoundary('tb-wide', 0, 0, 100_000, 1000),
        ...Array.from({ length: 120 }, (_, index) =>
          boxAt(
            `el-n${String(index).padStart(3, '0')}`,
            100 + (index % 10) * 9100,
            100 + Math.floor(index / 10) * 60,
            'process',
            { width: 9000, height: 40 },
          ),
        ),
        ...Array.from({ length: 119 }, (_, index) =>
          flowFrom(
            `el-f${String(index).padStart(3, '0')}`,
            `el-n${String(index).padStart(3, '0')}`,
            `el-n${String(index + 1).padStart(3, '0')}`,
          ),
        ),
        boxBoundary('tb-outer', 0, 0, 200_000, 3000),
        boxAt('el-in', 200_000 - 300, 2000),
        boxAt('el-in-2', 200_000 - 290, 2010),
        boxAt('el-out', 2000, 4000),
        boxAt('el-out-2', 2010, 4010),
        loose('el-loose', attached('el-out'), freeAt(-500, -500)),
      ],
    });
    const boxes = placeElements(model.diagrams[0], model);
    const { bound } = geometryLimits;
    expect(
      [...boxes.values()].filter(
        ({ position, size }) =>
          position.x < -bound ||
          position.y < -bound ||
          size.width > bound ||
          size.height > bound ||
          position.x + size.width > bound ||
          position.y + size.height > bound,
      ),
    ).toEqual([]);
    expect(sorted(boxes.keys())).toEqual([
      'el-in',
      'el-in-2',
      'el-out',
      'el-out-2',
    ]);
  });

  it('gives flows that span many layers points in the layers between only while the budget allows', () => {
    const count = 300;
    const half = count / 2;
    const model = modelWith({
      elements: [
        ...Array.from({ length: count }, (_, index) =>
          boxAt(
            `el-n${String(index)}`,
            (index % 30) * 150,
            Math.floor(index / 30) * 120,
            'process',
          ),
        ),
        ...Array.from({ length: count - 1 }, (_, index) =>
          flowFrom(
            `el-c${String(index)}`,
            `el-n${String(index)}`,
            `el-n${String(index + 1)}`,
          ),
        ),
        ...Array.from({ length: half }, (_, index) =>
          flowFrom(
            `el-l${String(index)}`,
            `el-n${String(index)}`,
            `el-n${String(index + half)}`,
          ),
        ),
      ],
    });
    const budget = { steps: 200_000, perElement: 0, ceiling: 200_000 };
    const first = placementWork(model.diagrams[0], model, {}, budget);
    expect(first.steps).toBeLessThanOrEqual(budget.ceiling);
    expect(placementWork(model.diagrams[0], model, {}, budget)).toEqual(first);
    expect(overlaps(placedWith(model, first.boxes))).toEqual([]);
    const larger = placementWork(
      model.diagrams[0],
      model,
      {},
      { ...budget, steps: 2_000_000, ceiling: 2_000_000 },
    );
    expect(larger.steps).toBeGreaterThan(first.steps);
    expect(larger.steps).toBeLessThanOrEqual(2_000_000);
  });
});

const containing = (
  ...entries: readonly (readonly [string, readonly string[]])[]
): PlacementOptions => ({
  contain: new Map(
    entries.map(([boundary, ids]) => [
      elementId(boundary),
      new Set(ids.map((id) => elementId(id))),
    ]),
  ),
});

const regrouped = (
  model: Model,
  boundary: string,
  ids: readonly string[],
  leaves: readonly string[] = [],
): Map<string, string[]> =>
  new Map(
    [...holders(model)].map(([id, holds]) => [
      id,
      ids.includes(id)
        ? [boundary, ...holds.filter((held) => !leaves.includes(held))]
        : holds,
    ]),
  );

const sortedHolders = (held: ReadonlyMap<string, readonly string[]>) =>
  new Map([...held].map(([id, holds]) => [id, sorted(holds)]));

const withNew = (model: Model): Model =>
  modelWith({
    elements: [
      boxBoundary('tb-new', 0, -400, 180, 80),
      ...drawnElements(model, model.diagrams[0]),
    ],
  });

describe('placeElements, told what a boundary is to hold', () => {
  const crowd = tangle(60, 90, 5, true);

  it.each([
    ['from outside every boundary', ['el-n30', 'el-n41', 'el-n55'], []],
    [
      'from inside others and from outside',
      ['el-n0', 'el-n7', 'el-n41'],
      ['tb-outer', 'tb-inner'],
    ],
  ])(
    'puts the elements named inside, %s, and moves no other in or out',
    (_name, ids, leaves) => {
      const model = withNew(crowd);
      const options = containing(['tb-new', ids]);
      const after = placed(model, options);
      expect(sortedHolders(holders(after))).toEqual(
        sortedHolders(regrouped(model, 'tb-new', ids, leaves)),
      );
      expect(overlaps(after)).toEqual([]);
      expect(placed(after, options)).toBe(after);
      expect(placed(after)).toBe(after);
    },
  );

  it('adds to what a boundary holds, and leaves one already inside in the boundary nearest it', () => {
    const inner = [...holders(crowd)].flatMap(([id, holds]) =>
      holds.includes('tb-inner') ? [id] : [],
    );
    const after = placed(
      crowd,
      containing(['tb-outer', ['el-n50', ...inner.slice(0, 1)]]),
    );
    expect(inner.length).toBeGreaterThan(0);
    expect(sortedHolders(holders(after))).toEqual(
      sortedHolders(regrouped(crowd, 'tb-outer', ['el-n50'])),
    );
  });

  it('nests a boundary with what it holds, whatever the order the call names them in', () => {
    const model = withNew(crowd);
    for (const options of [
      containing(['tb-new', ['tb-inner', 'el-n50']], ['tb-inner', ['el-n51']]),
      containing(['tb-inner', ['el-n51']], ['tb-new', ['el-n50', 'tb-inner']]),
    ]) {
      const held = holders(placed(model, options));
      expect(held.get('tb-inner')).toEqual(['tb-new']);
      expect(sorted(held.get('el-n51') ?? [])).toEqual(['tb-inner', 'tb-new']);
      expect(held.get('el-n50')).toEqual(['tb-new']);
      const inInner = [...holders(model)].flatMap(([id, holds]) =>
        holds.includes('tb-inner') ? [id] : [],
      );
      expect(inInner.map((id) => sorted(held.get(id) ?? []))).toEqual(
        inInner.map(() => ['tb-inner', 'tb-new']),
      );
    }
  });

  it('draws an element named for two boundaries the call nests inside both, whatever the order', () => {
    const model = modelWith({
      elements: [
        boxBoundary('tb-out', 0, -400, 180, 80),
        boxBoundary('tb-in', 0, -600, 180, 80),
        boxAt('el-a', 0, 0),
        boxAt('el-b', 300, 0),
        flowFrom('el-ab', 'el-a', 'el-b'),
      ],
    });
    const [one, other] = [
      containing(['tb-in', ['el-b']], ['tb-out', ['el-a', 'tb-in', 'el-b']]),
      containing(['tb-out', ['el-b', 'tb-in', 'el-a']], ['tb-in', ['el-b']]),
    ].map((options) => placed(model, options));
    expect(sorted(holders(one).get('el-b') ?? [])).toEqual(['tb-in', 'tb-out']);
    expect(holders(one).get('el-a')).toEqual(['tb-out']);
    expect(boxesOf(one)).toEqual(boxesOf(other));
  });

  it('keeps an element in the boundary named for it while the one between them moves out', () => {
    const model = modelWith({
      elements: [
        boxBoundary('tb-to', 2000, 0, 300, 200),
        boxBoundary('tb-out', 0, 0, 900, 700),
        boxBoundary('tb-in', 50, 100, 500, 400),
        boxAt('el-n', 120, 200),
        boxAt('el-other', 300, 200),
      ],
    });
    const held = holders(
      placed(model, containing(['tb-to', ['tb-in']], ['tb-out', ['el-n']])),
    );
    expect(held.get('el-n')).toEqual(['tb-out']);
    expect(held.get('tb-in')).toEqual(['tb-to']);
    expect(sorted(held.get('el-other') ?? [])).toEqual(['tb-in', 'tb-to']);
  });

  it('grows a boundary that holds a pinned element in place, and moves only what the call names', () => {
    const model = modelWith({
      elements: [
        boxBoundary('tb-b', 0, 0, 300, 200),
        boxAt('el-pin', 40, 80),
        boxAt('el-in', 4000, 3000),
        boxAt('el-other', 900, 900),
      ],
    });
    const options = {
      ...containing(['tb-b', ['el-in']]),
      pinned: new Set([elementId('el-pin')]),
      elements: new Set([elementId('el-in')]),
    };
    const after = placed(model, options);
    const boxes = boxesOf(after);
    expect(boxes.get('tb-b')?.position).toEqual({ x: 0, y: 0 });
    expect(boxes.get('tb-b')?.size.width).toBeLessThan(1000);
    expect(boxes.get('el-pin')).toEqual(boxesOf(model).get('el-pin'));
    expect(boxes.get('el-other')).toEqual(boxesOf(model).get('el-other'));
    expect(holders(after).get('el-in')).toEqual(['tb-b']);
    expect(overlaps(after)).toEqual([]);
  });

  it.each<readonly [string, PlacementOptions]>([
    [
      'the element is pinned',
      {
        ...containing(['tb-new', ['el-n50']]),
        pinned: new Set([elementId('el-n50')]),
      },
    ],
    [
      'the boundary is pinned at a size with no room',
      {
        ...containing(['tb-new', ['el-n50']]),
        pinned: new Set([elementId('tb-new')]),
      },
    ],
    ['the element holds the boundary', containing(['tb-inner', ['tb-outer']])],
    ['the boundary is to hold itself', containing(['tb-new', ['tb-new']])],
    [
      'the call turns two boundaries inside out',
      containing(['tb-inner', ['tb-outer']], ['tb-new', ['tb-inner']]),
    ],
  ])('moves nothing in or out where %s', (_name, options) => {
    const model = withNew(crowd);
    expect(holders(placed(model, options))).toEqual(holders(model));
  });
});
