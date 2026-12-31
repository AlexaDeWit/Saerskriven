import {
  geometryLimits,
  setFlowRoutes,
  type ElementId,
  type FlowRoute,
  type Model,
  type Point,
} from '@saerskriven/model';
import {
  attached,
  boxAt,
  elementId,
  flowBetween,
  flowFrom,
  modelWith,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import {
  crowdedRoutingTimeout,
  fullBudgetRoutingTimeout,
  largeRoutingTimeout,
} from './flow-routes.fixtures.js';
import {
  boxesInTheWay,
  gridPoints,
  routeFlows,
  routingBudget,
  routingWork,
} from './flow-routes.js';
import type { NodeBox } from './handles.js';
import { layoutDiagram, type CanvasEdge, type CanvasLayout } from './layout.js';
import { nodeTextPlacement, textPlacementCorners } from './text-placement.js';

const flowsOf = (model: Model, diagram = 0): Set<ElementId> =>
  new Set(
    model.diagrams[diagram].placements.flatMap((placement) =>
      'waypoints' in placement ? [placement.element] : [],
    ),
  );

const routesOf = (
  model: Model,
  flows: ReadonlySet<ElementId> = flowsOf(model),
): Map<ElementId, FlowRoute> => routeFlows(model.diagrams[0], model, flows);

const routed = (
  model: Model,
  flows: ReadonlySet<ElementId> = flowsOf(model),
): Model =>
  Result.getOrThrow(
    setFlowRoutes(model, model.diagrams[0].id, routesOf(model, flows)),
  );

const laid = (model: Model): CanvasLayout =>
  layoutDiagram(model.diagrams[0], model);

const pointsOf = (edge: CanvasEdge): readonly Point[] => [
  edge.source,
  ...edge.waypoints,
  edge.target,
];

const segmentsOf = (edge: CanvasEdge): (readonly [Point, Point])[] => {
  const points = pointsOf(edge);
  return points.slice(1).map((end, index) => [points[index], end] as const);
};

const level = (one: number, other: number): boolean => one === other;

const axisAligned = ([from, to]: readonly [Point, Point]): boolean =>
  level(from.x, to.x) || level(from.y, to.y);

const throughBox = (
  [from, to]: readonly [Point, Point],
  box: NodeBox,
): boolean => {
  const minX = box.position.x;
  const minY = box.position.y;
  const maxX = minX + box.size.width;
  const maxY = minY + box.size.height;
  const low = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) };
  const high = { x: Math.max(from.x, to.x), y: Math.max(from.y, to.y) };
  return low.x < maxX && high.x > minX && low.y < maxY && high.y > minY;
};

const routesMeet = (one: CanvasEdge, other: CanvasEdge): boolean =>
  segmentsOf(one).some(([from, to]) =>
    segmentsOf(other).some(
      ([start, end]) =>
        Math.min(from.x, to.x) <= Math.max(start.x, end.x) &&
        Math.min(start.x, end.x) <= Math.max(from.x, to.x) &&
        Math.min(from.y, to.y) <= Math.max(start.y, end.y) &&
        Math.min(start.y, end.y) <= Math.max(from.y, to.y),
    ),
  );

const edgeOf = (layout: CanvasLayout, id: string): CanvasEdge => {
  const found = layout.edges.find((edge) => edge.id === id);
  if (found === undefined) {
    throw new Error(`No edge ${id} in the layout`);
  }
  return found;
};

const kinds = ['actor', 'process', 'store'] as const;

const grid = (
  columns: number,
  rows: number,
  flows: number,
  seed: number,
): Model => {
  const nodes = Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return boxAt(
      `el-node-${String(index)}`,
      column * 220 + (row % 2) * 40,
      row * 160,
      kinds[index % kinds.length],
      { width: 120 + (index % 4) * 10, height: 60 },
    );
  });
  let drawn = seed;
  const next = (): number => {
    drawn = (drawn * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((drawn / 2_147_483_648) * nodes.length);
  };
  const joined = Array.from({ length: flows }, (_, index) => {
    const source = next();
    const picked = next();
    const target = picked === source ? (source + 1) % nodes.length : picked;
    return flowFrom(
      `el-flow-${String(index).padStart(3, '0')}`,
      nodes[source].id,
      nodes[target].id,
    );
  });
  return modelWith({ elements: [...nodes, ...joined] });
};

describe.each([
  ['forty flows among twenty-four boxes', grid(6, 4, 40, 7)],
  ['sixty flows among thirty-five boxes', grid(7, 5, 60, 30)],
])('routing %s at right angles', (_name, crowded) => {
  const after = routed(crowded);
  const layout = laid(after);

  it('draws every segment of every flow horizontally or vertically', () => {
    expect(
      layout.edges.flatMap((edge) =>
        segmentsOf(edge)
          .filter((segment) => !axisAligned(segment))
          .map(() => edge.id),
      ),
    ).toEqual([]);
  });

  it('runs no flow through a box that is not one of its ends', () => {
    const boxes = layout.nodes;
    expect(
      layout.edges.flatMap((edge) =>
        boxes
          .filter(
            (node) =>
              node.id !== edge.sourceElement &&
              node.id !== edge.targetElement &&
              segmentsOf(edge).some((segment) => throughBox(segment, node)),
          )
          .map((node) => [edge.id, node.id]),
      ),
    ).toEqual([]);
  });

  it('pins the side each end leaves from', () => {
    const routes = routesOf(crowded);
    expect(
      layout.edges.every((edge) => {
        const route = routes.get(edge.id);
        return (
          edge.sourcePin === route?.sourceSide &&
          edge.targetPin === route?.targetSide &&
          edge.sourcePin !== undefined &&
          edge.targetPin !== undefined
        );
      }),
    ).toBe(true);
  });

  it('gives the same routes on every run, so a second run changes nothing', () => {
    expect(routesOf(crowded)).toEqual(routesOf(crowded));
    expect(routesOf(after)).toEqual(routesOf(crowded));
    expect(routed(after)).toBe(after);
  });
});

const pinned = (id: string, source: string, target: string, side: string) => ({
  ...flowBetween(
    { ...attached(source), side },
    { ...attached(target), side: side === 'right' ? 'left' : 'right' },
    [],
  ),
  id,
});

describe('a route between two elements', () => {
  it('runs straight where the ends face each other, through a boundary between them', () => {
    const model = modelWith({
      elements: [
        boxAt('el-inside', 0, 0),
        boxAt('el-outside', 400, 0),
        {
          kind: 'trust-boundary',
          id: 'el-zone',
          name: 'Zone',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          shape: {
            kind: 'box',
            position: { x: -20, y: -20 },
            size: { width: 200, height: 120 },
          },
        },
        flowFrom('el-out', 'el-inside', 'el-outside'),
      ],
    });
    expect(routesOf(model).get(elementId('el-out'))).toEqual({
      sourceSide: 'right',
      targetSide: 'left',
      waypoints: [],
    });
  });

  it('runs straight rather than step aside by a few units, and does so again', () => {
    const model = modelWith({
      elements: [
        boxAt('el-from', 0, 0),
        boxAt('el-to', 400, 6, 'process'),
        flowFrom('el-out', 'el-from', 'el-to'),
        flowFrom('el-back', 'el-to', 'el-from'),
      ],
    });
    const once = routed(model);
    for (const edge of laid(once).edges) {
      expect(edge.waypoints).toEqual([]);
      expect(edge.source.y).toBeCloseTo(edge.target.y);
    }
    expect(routed(once)).toEqual(once);
  });

  it('takes the small steps out of two flows that must trade places for it', () => {
    const model = modelWith({
      elements: [
        boxAt('el-store', 32, 171, 'store', { width: 119, height: 71 }),
        boxAt('el-actor', 244, 174, 'actor', { width: 109, height: 62 }),
        flowFrom('el-one', 'el-store', 'el-actor'),
        flowFrom('el-two', 'el-store', 'el-actor'),
      ],
    });
    const { edges } = laid(routed(model));
    expect(edges.map(({ waypoints }) => waypoints)).toEqual([[], []]);
    expect(edges.map(({ source, target }) => target.y - source.y)).toEqual([
      expect.closeTo(0),
      expect.closeTo(0),
    ]);
  });

  it('lines up a reply first where that makes the room for the flow', () => {
    const model = modelWith({
      elements: [
        boxAt('el-process', 39, 188, 'process', { width: 148, height: 76 }),
        boxAt('el-store', 256, 191, 'store', { width: 151, height: 61 }),
        flowFrom('el-one', 'el-process', 'el-store'),
        flowFrom('el-two', 'el-store', 'el-process'),
      ],
    });
    expect(laid(routed(model)).edges.map(({ waypoints }) => waypoints)).toEqual(
      [[], []],
    );
  });

  it('gives one flow the same route on every run beside a straight one it leaves alone', () => {
    const model = modelWith({
      elements: [
        boxAt('aa', 0, 0, 'store', { width: 120, height: 80 }),
        boxAt('bb', 200, 1, 'store', { width: 120, height: 60 }),
        pinned('el-one', 'aa', 'bb', 'right'),
        pinned('el-two', 'bb', 'aa', 'left'),
      ],
    });
    const one = new Set([elementId('el-one')]);
    const once = routed(model, one);
    const twice = routed(once, one);
    expect(twice).toEqual(once);
    expect(routed(twice, one)).toEqual(once);
  });

  it('keeps a small step that takes it clear of a box', () => {
    const model = modelWith({
      elements: [
        boxAt('el-from', 0, 0),
        boxAt('el-to', 400, 4),
        boxAt('el-above', 160, -56, 'store', { width: 100, height: 90 }),
        boxAt('el-below', 270, 54, 'store', { width: 100, height: 90 }),
        flowFrom('el-between', 'el-from', 'el-to'),
      ],
    });
    const { nodes, edges } = laid(routed(model));
    expect(edges[0].waypoints).toHaveLength(2);
    expect(edges[0].target.y - edges[0].source.y).toBe(4);
    expect(boxesInTheWay(edges[0], nodes)).toEqual([]);
    expect(segmentsOf(edges[0]).every(axisAligned)).toBe(true);
  });

  it('goes around a box that stands between its ends', () => {
    const model = modelWith({
      elements: [
        boxAt('el-from', 0, 0),
        boxAt('el-wall', 200, -100, 'store', { width: 120, height: 280 }),
        boxAt('el-to', 400, 0),
        flowFrom('el-around', 'el-from', 'el-to'),
      ],
    });
    const edge = edgeOf(laid(routed(model)), 'el-around');
    const wall = laid(model).nodes.find((node) => node.id === 'el-wall');
    expect(edge.waypoints.length).toBeGreaterThan(1);
    expect(segmentsOf(edge).every(axisAligned)).toBe(true);
    expect(
      wall !== undefined &&
        segmentsOf(edge).some((segment) => throughBox(segment, wall)),
    ).toBe(false);
  });

  it('goes around the name at the top of a boundary it crosses', () => {
    const model = routed(
      modelWith({
        elements: [
          {
            kind: 'trust-boundary',
            id: 'tb-zone',
            name: 'Payment zone',
            description: '',
            outOfScope: false,
            reasonOutOfScope: '',
            shape: {
              kind: 'box',
              position: { x: 300, y: 0 },
              size: { width: 300, height: 400 },
            },
          },
          boxAt('el-a', 0, 0, 'process', { width: 120, height: 40 }),
          boxAt('el-b', 800, 0, 'process', { width: 120, height: 40 }),
          flowBetween(attached('el-a'), attached('el-b'), []),
        ],
      }),
    );
    const { nodes, edges } = laid(model);
    const names = nodes
      .filter(({ kind }) => kind === 'boundary-box')
      .map((node) => {
        const corners = textPlacementCorners(nodeTextPlacement(node));
        const xs = corners.map(({ x }) => node.position.x + x);
        const ys = corners.map(({ y }) => node.position.y + y);
        return {
          position: { x: Math.min(...xs), y: Math.min(...ys) },
          size: {
            width: Math.max(...xs) - Math.min(...xs),
            height: Math.max(...ys) - Math.min(...ys),
          },
        };
      });
    expect(names).toHaveLength(1);
    expect(edges[0].waypoints).not.toEqual([]);
    expect(
      segmentsOf(edges[0]).filter((segment) =>
        names.some((name) => throughBox(segment, name)),
      ),
    ).toEqual([]);
  });

  it('moves apart two routes that share a narrow corridor', () => {
    const model = modelWith({
      elements: [
        boxAt('el-left-a', 0, 0),
        boxAt('el-left-b', 0, 300),
        boxAt('el-upper', 300, -400, 'store', { width: 120, height: 500 }),
        boxAt('el-lower', 300, 130, 'store', { width: 120, height: 500 }),
        boxAt('el-right-a', 600, 0),
        boxAt('el-right-b', 600, 300),
        flowFrom('el-flow-a', 'el-left-a', 'el-right-b'),
        flowFrom('el-flow-b', 'el-left-b', 'el-right-a'),
      ],
    });
    const layout = laid(routed(model));
    const inCorridor = (id: string): number[] =>
      segmentsOf(edgeOf(layout, id)).flatMap(([from, to]) =>
        level(from.y, to.y) &&
        Math.min(from.x, to.x) <= 300 &&
        Math.max(from.x, to.x) >= 420
          ? [from.y]
          : [],
      );
    const [first] = inCorridor('el-flow-a');
    const [second] = inCorridor('el-flow-b');
    expect(Math.abs(first - second)).toBeGreaterThanOrEqual(8);
    expect([first, second].every((y) => y > 100 && y < 130)).toBe(true);
  });

  it('spreads ends that share a side and leaves each at a right angle', () => {
    const model = modelWith({
      elements: [
        boxAt('el-hub', 0, 0, 'process', { width: 160, height: 380 }),
        ...[0, 150, 300].map((y, index) =>
          boxAt(`el-spoke-${String(index)}`, 400, y),
        ),
        ...[0, 1, 2].map((index) =>
          flowFrom(
            `el-to-${String(index)}`,
            'el-hub',
            `el-spoke-${String(index)}`,
          ),
        ),
      ],
    });
    const layout = laid(routed(model));
    const edges = [0, 1, 2].map((index) =>
      edgeOf(layout, `el-to-${String(index)}`),
    );
    expect(edges.map((edge) => edge.sourceSide)).toEqual([
      'right',
      'right',
      'right',
    ]);
    expect(new Set(edges.map((edge) => edge.source.y)).size).toBe(3);
    expect(edges.every((edge) => segmentsOf(edge).every(axisAligned))).toBe(
      true,
    );
  });

  it.each([
    ['a request and its reply', 'el-b', 'el-a'],
    ['two flows the same way', 'el-a', 'el-b'],
  ])('runs %s side by side without crossing', (_name, source, target) => {
    const size = { width: 180, height: 80 };
    const pairs = kinds.flatMap((one) =>
      kinds.map((other) => [one, other] as const),
    );
    const steps = [-450, -300, -225, -60, 0, 60, 225, 300, 450];
    const crossed = steps.flatMap((x) =>
      [-300, -180, -75, 0, 75, 180, 300]
        .filter((y) => Math.abs(x) >= 280 || Math.abs(y) >= 180)
        .flatMap((y) => pairs.map(([one, other]) => ({ y, one, other })))
        .filter(({ y, one, other }) => {
          const layout = laid(
            routed(
              modelWith({
                elements: [
                  boxAt('el-a', 0, 0, one, size),
                  boxAt('el-b', x, y, other, size),
                  flowFrom('el-other', source, target),
                  flowFrom('el-request', 'el-a', 'el-b'),
                ],
              }),
            ),
          );
          return routesMeet(
            edgeOf(layout, 'el-request'),
            edgeOf(layout, 'el-other'),
          );
        })
        .map(
          ({ y, one, other }) => `${one} ${other} ${String(x)}, ${String(y)}`,
        ),
    );
    expect(crossed).toEqual([]);
  });

  it('starts a free end, and an end drawn away, at its own point', () => {
    const model = modelWith({
      diagrams: [
        {
          id: 'd',
          title: 'Diagram',
          elements: [
            boxAt('el-here', 0, 0),
            {
              ...flowBetween(
                { kind: 'free', position: { x: -200, y: 300 } },
                attached('el-here'),
                [],
              ),
              id: 'el-free',
            },
            {
              ...flowBetween(
                attached('el-here'),
                {
                  kind: 'away',
                  element: 'el-there',
                  position: { x: 400, y: 250 },
                },
                [],
              ),
              id: 'el-away',
            },
          ],
        },
        { id: 'e', title: 'Elsewhere', elements: [boxAt('el-there', 0, 0)] },
      ],
    });
    const routes = routesOf(model);
    expect(routes.get(elementId('el-free'))?.sourceSide).toBeUndefined();
    expect(routes.get(elementId('el-away'))?.targetSide).toBeUndefined();
    const layout = laid(routed(model));
    const free = edgeOf(layout, 'el-free');
    const away = edgeOf(layout, 'el-away');
    expect([free.source, away.target]).toEqual([
      { x: -200, y: 300 },
      { x: 400, y: 250 },
    ]);
    expect(
      [free, away].every((edge) => segmentsOf(edge).every(axisAligned)),
    ).toBe(true);
  });

  it('routes only the flows asked for, and leaves the others their bends', () => {
    const bent = [{ x: 200, y: 300 }];
    const model = modelWith({
      elements: [
        boxAt('el-from', 0, 0),
        boxAt('el-to', 400, 0),
        flowFrom('el-routed', 'el-from', 'el-to'),
        {
          ...flowBetween(attached('el-to'), attached('el-from'), bent),
          id: 'el-kept',
        },
      ],
    });
    const routes = routesOf(model, new Set([elementId('el-routed')]));
    expect([...routes.keys()]).toEqual(['el-routed']);
    expect(
      edgeOf(laid(routed(model, new Set([elementId('el-routed')]))), 'el-kept')
        .waypoints,
    ).toEqual(bent);
  });
});

describe('routing a crowded drawing placed by hand', () => {
  it(
    'routes 169 boxes placed off any grid and 80 flows within a bound on the work',
    () => {
      let drawn = 5;
      const next = (): number => {
        drawn = (drawn * 1_103_515_245 + 12_345) % 2_147_483_648;
        return drawn / 2_147_483_648;
      };
      const nodes = Array.from({ length: 169 }, (_, index) => {
        const width = 60 + Math.round(next() * 100);
        const height = 40 + Math.round(next() * 60);
        return boxAt(
          `el-node-${String(index)}`,
          (index % 13) * 240 + Math.round(next() * 60),
          Math.floor(index / 13) * 180 + Math.round(next() * 60),
          kinds[index % kinds.length],
          { width, height },
        );
      });
      const joined = Array.from({ length: 80 }, (_, index) => {
        const source = Math.floor(next() * nodes.length);
        const picked = Math.floor(next() * nodes.length);
        const target = picked === source ? (source + 1) % nodes.length : picked;
        return flowFrom(
          `el-flow-${String(index).padStart(3, '0')}`,
          nodes[source].id,
          nodes[target].id,
        );
      });
      const model = modelWith({ elements: [...nodes, ...joined] });
      const { routes, states } = routingWork(
        model.diagrams[0],
        model,
        flowsOf(model),
      );
      expect(routes.size).toBe(joined.length);
      expect(states).toBeLessThan(4_000_000);
    },
    crowdedRoutingTimeout,
  );
});

const randomly = (seed: number): (() => number) => {
  let drawn = seed;
  return () => {
    drawn = (drawn * 1_103_515_245 + 12_345) % 2_147_483_648;
    return drawn / 2_147_483_648;
  };
};

const joinedAt = (
  next: () => number,
  nodes: readonly { readonly id: string }[],
  count: number,
): ReturnType<typeof flowFrom>[] =>
  Array.from({ length: count }, (_, index) => {
    const source = Math.floor(next() * nodes.length);
    const picked = Math.floor(next() * nodes.length);
    const target = picked === source ? (source + 1) % nodes.length : picked;
    return flowFrom(
      `el-f${String(index).padStart(4, '0')}`,
      nodes[source].id,
      nodes[target].id,
    );
  });

const scattered = (
  count: number,
  flows: number,
  seed: number,
  width: number,
  height: number,
): Model => {
  const next = randomly(seed);
  const nodes = Array.from({ length: count }, (_, index) =>
    boxAt(
      `el-n${String(index)}`,
      Math.round(next() * width),
      Math.round(next() * height),
      kinds[index % kinds.length],
      {
        width: 60 + Math.round(next() * 200),
        height: 40 + Math.round(next() * 120),
      },
    ),
  );
  return modelWith({ elements: [...nodes, ...joinedAt(next, nodes, flows)] });
};

const spaced = (
  count: number,
  flows: number,
  seed: number,
  width: number,
): Model => {
  const next = randomly(seed);
  const nodes: ReturnType<typeof boxAt>[] = [];
  for (let index = 0; index < count; index += 1) {
    for (let attempt = 0; attempt < 500; attempt += 1) {
      const node = boxAt(
        `el-n${String(index)}`,
        Math.round(next() * width),
        Math.round(next() * width * 0.6),
        kinds[Math.floor(next() * kinds.length)],
        {
          width: 40 + Math.round(next() * 160),
          height: 30 + Math.round(next() * 100),
        },
      );
      const apart = nodes.every(
        (other) =>
          node.position.x >= other.position.x + other.size.width + 2 ||
          other.position.x >= node.position.x + node.size.width + 2 ||
          node.position.y >= other.position.y + other.size.height + 2 ||
          other.position.y >= node.position.y + node.size.height + 2,
      );
      if (apart) {
        nodes.push(node);
        break;
      }
    }
  }
  const joined = Array.from({ length: flows }, (_, index) => {
    const source = next() < 0.3 ? 0 : Math.floor(next() * nodes.length);
    const picked = Math.floor(next() * nodes.length);
    const target = picked === source ? (source + 1) % nodes.length : picked;
    return flowFrom(
      `el-f${String(index).padStart(4, '0')}`,
      nodes[source].id,
      nodes[target].id,
    );
  });
  return modelWith({ elements: [...nodes, ...joined] });
};

const packed = (seed: number): Model => {
  const next = randomly(seed);
  const nodes = Array.from({ length: 100 }, (_, index) => {
    const width = 60 + Math.round(next() * 100);
    const height = 40 + Math.round(next() * 60);
    return boxAt(
      `el-n${String(index)}`,
      (index % 10) * 180 + Math.round(next() * 15),
      Math.floor(index / 10) * 120 + Math.round(next() * 15),
      kinds[index % kinds.length],
      { width, height },
    );
  });
  return modelWith({ elements: [...nodes, ...joinedAt(next, nodes, 80)] });
};

const slanted = (layout: CanvasLayout): string[] =>
  layout.edges.flatMap((edge) =>
    segmentsOf(edge)
      .filter((segment) => !axisAligned(segment))
      .map(() => edge.id),
  );

const storedSlants = (routes: ReadonlyMap<ElementId, FlowRoute>): string[] =>
  [...routes].flatMap(([id, { waypoints }]) =>
    waypoints
      .slice(1)
      .filter((point, index) => !axisAligned([waypoints[index], point]))
      .map(() => id),
  );

const throughOthers = (layout: CanvasLayout, spared = new Set<string>()) =>
  layout.edges.flatMap((edge) =>
    layout.nodes
      .filter(
        (node) =>
          !spared.has(node.id) &&
          node.id !== edge.sourceElement &&
          node.id !== edge.targetElement &&
          segmentsOf(edge).some((segment) => throughBox(segment, node)),
      )
      .map((node) => [edge.id, node.id]),
  );

const routedAcross = (
  count: number,
  flows: number,
  seed: number,
  width: number,
  height: number,
): {
  readonly routed: number;
  readonly stored: string[];
  readonly drawn: string[];
  readonly states: number;
} => {
  const model = scattered(count, flows, seed, width, height);
  const { routes, states } = routingWork(
    model.diagrams[0],
    model,
    flowsOf(model),
  );
  return {
    routed: routes.size,
    stored: storedSlants(routes),
    drawn: slanted(
      laid(
        Result.getOrThrow(setFlowRoutes(model, model.diagrams[0].id, routes)),
      ),
    ),
    states,
  };
};

describe('routing boxes that overlap', () => {
  it.each([
    ['a hundred boxes', 100, 80, 1, 1500, 900],
    ['a hundred boxes, another seed', 100, 80, 2, 1500, 900],
    ['a hundred boxes, a third seed', 100, 80, 12, 1500, 900],
  ])(
    'keeps every segment stored and drawn horizontal or vertical: %s',
    (_name, count, flows, seed, width, height) => {
      const outcome = routedAcross(count, flows, seed, width, height);
      expect(outcome).toMatchObject({ routed: flows, stored: [], drawn: [] });
      expect(outcome.states).toBeLessThan(4_000_000);
    },
    crowdedRoutingTimeout,
  );

  it.each([
    ['forty boxes piled up', 40, 30, 3, 600, 400],
    ['forty boxes piled up, another seed', 40, 30, 7, 600, 400],
  ])(
    'keeps every segment stored and drawn horizontal or vertical: %s',
    (_name, count, flows, seed, width, height) => {
      const outcome = routedAcross(count, flows, seed, width, height);
      expect(outcome).toMatchObject({ routed: flows, stored: [], drawn: [] });
      expect(outcome.states).toBeLessThan(4_000_000);
    },
  );

  it('routes across a note behind the drawing as across open space', () => {
    const inner = Array.from({ length: 12 }, (_, index) =>
      boxAt(
        `el-inner-${String(index)}`,
        40 + (index % 4) * 200,
        40 + Math.floor(index / 4) * 150,
        kinds[index % kinds.length],
        { width: 80, height: 50 },
      ),
    );
    const outer = Array.from({ length: 12 }, (_, index) =>
      boxAt(
        `el-outer-${String(index)}`,
        1000 + (index % 4) * 200,
        Math.floor(index / 4) * 150,
        kinds[index % kinds.length],
        { width: 80, height: 50 },
      ),
    );
    const note = {
      ...boxAt('el-note', 0, 0, 'text', { width: 860, height: 520 }),
      name: '',
      text: 'background',
    };
    const joined = inner.map((box, index) =>
      flowFrom(
        `el-flow-${String(index).padStart(2, '0')}`,
        box.id,
        outer[(index * 5) % outer.length].id,
      ),
    );
    const model = modelWith({
      elements: [note, ...inner, ...outer, ...joined],
    });
    const { routes, states } = routingWork(
      model.diagrams[0],
      model,
      flowsOf(model),
    );
    const layout = laid(
      Result.getOrThrow(setFlowRoutes(model, model.diagrams[0].id, routes)),
    );
    expect(routes.size).toBe(joined.length);
    expect(slanted(layout)).toEqual([]);
    expect(throughOthers(layout, new Set(['el-note']))).toEqual([]);
    expect(states).toBeLessThan(500_000);
  });
  it('lets a free end inside a note leave across it, as across open space', () => {
    const model = modelWith({
      elements: [
        {
          ...boxAt('el-note', 0, 0, 'text', { width: 600, height: 400 }),
          name: '',
          text: 'background',
        },
        boxAt('el-left', -300, 180, 'actor', { width: 80, height: 40 }),
        {
          ...flowBetween(
            { kind: 'free', position: { x: 580, y: 200 } },
            attached('el-left'),
            [],
          ),
          id: 'el-free',
        },
      ],
    });
    const layout = laid(routed(model));
    const free = edgeOf(layout, 'el-free');
    expect(free.source).toEqual({ x: 580, y: 200 });
    expect(segmentsOf(free).every(axisAligned)).toBe(true);
    expect(pointsOf(free).every(({ x }) => x <= 580)).toBe(true);
  });
});

describe('moving routes apart', () => {
  it.each([9, 21])(
    'never moves a route into a box its search kept clear of (seed %i)',
    (seed) => {
      const model = packed(seed);
      expect(throughOthers(laid(routed(model)))).toEqual([]);
    },
    crowdedRoutingTimeout,
  );
});

const piled = (
  count: number,
  flows: number,
  seed: number,
  width: number,
  height: number,
): Model => {
  const next = randomly(seed);
  const nodes = Array.from({ length: count }, (_, index) =>
    boxAt(
      `el-n${String(index)}`,
      Math.round(next() * width * 100) / 100,
      Math.round(next() * height * 100) / 100,
      kinds[index % kinds.length],
      {
        width: 60 + Math.round(next() * 100),
        height: 40 + Math.round(next() * 60),
      },
    ),
  );
  return modelWith({ elements: [...nodes, ...joinedAt(next, nodes, flows)] });
};

const nestedNotes = (notes: number, count: number, flows: number): Model => {
  const next = randomly(3);
  const columns = Math.ceil(Math.sqrt(count));
  const behind = Array.from({ length: notes }, (_, index) => ({
    ...boxAt(
      `el-note-${String(index)}`,
      -10 * index - 10,
      -10 * index - 10,
      'text',
      {
        width: columns * 200 + 20 * index + 20,
        height: columns * 150 + 20 * index + 20,
      },
    ),
    name: '',
    text: `background ${String(index)}`,
  }));
  const nodes = Array.from({ length: count }, (_, index) =>
    boxAt(
      `el-n${String(index)}`,
      (index % columns) * 200 + Math.round(next() * 40),
      Math.floor(index / columns) * 150 + Math.round(next() * 40),
      kinds[index % kinds.length],
      { width: 80, height: 50 },
    ),
  );
  return modelWith({
    elements: [...behind, ...nodes, ...joinedAt(next, nodes, flows)],
  });
};

const routedPastWall = (wall: boolean): FlowRoute | undefined => {
  const model = modelWith({
    elements: [
      boxAt('el-a', 0, 0, 'process', { width: 100, height: 60 }),
      boxAt('el-b', 400, 0, 'store', { width: 100, height: 60 }),
      ...(wall
        ? [boxAt('el-wall', 102, -20, 'actor', { width: 40, height: 100 })]
        : []),
      flowFrom('el-f', 'el-a', 'el-b'),
    ],
  });
  return routingWork(model.diagrams[0], model, flowsOf(model), {
    states: 0,
    perFlow: 0,
    ceiling: 0,
  }).routes.get(elementId('el-f'));
};

describe('a bound on the work', () => {
  it(
    'routes 300 flows among 300 boxes that do not overlap with no flow through a box',
    () => {
      const model = spaced(300, 300, 4, 6000);
      const { routes, states } = routingWork(
        model.diagrams[0],
        model,
        flowsOf(model),
      );
      const layout = laid(
        Result.getOrThrow(setFlowRoutes(model, model.diagrams[0].id, routes)),
      );
      expect(model.diagrams[0].placements).toHaveLength(600);
      expect(routes.size).toBe(300);
      expect(throughOthers(layout)).toEqual([]);
      expect(slanted(layout)).toEqual([]);
      expect(states).toBeGreaterThan(8_000_000);
      expect(states).toBeLessThanOrEqual(routingBudget.ceiling);
    },
    fullBudgetRoutingTimeout,
  );

  it('leaves a box from a clear side where no search picked one and a box stands against the side that faces the other end', () => {
    expect(routedPastWall(false)).toMatchObject({
      sourceSide: 'right',
      targetSide: 'left',
    });
    expect(routedPastWall(true)).toMatchObject({
      sourceSide: 'bottom',
      targetSide: 'left',
    });
  });

  it('still routes every flow at right angles, the same way each time, once the searches run out', () => {
    const crowded = grid(6, 4, 40, 7);
    const budget = { states: 1000, perFlow: 50, ceiling: 2500 };
    const first = routingWork(
      crowded.diagrams[0],
      crowded,
      flowsOf(crowded),
      budget,
    );
    const second = routingWork(
      crowded.diagrams[0],
      crowded,
      flowsOf(crowded),
      budget,
    );
    expect(first.routes.size).toBe(40);
    expect(first.routes).toEqual(second.routes);
    expect(first.routes).not.toEqual(routesOf(crowded));
    expect(storedSlants(first.routes)).toEqual([]);
    expect(first.states).toBeLessThanOrEqual(budget.ceiling);
  });

  it(
    'spends one budget on the whole call, however crowded the drawing',
    () => {
      const model = piled(300, 300, 5, 500, 300);
      const budget = { states: 100_000, perFlow: 1000, ceiling: 250_000 };
      const { routes, states, points } = routingWork(
        model.diagrams[0],
        model,
        flowsOf(model),
        budget,
      );
      expect(routes.size).toBe(300);
      expect(storedSlants(routes)).toEqual([]);
      expect(states).toBeLessThanOrEqual(budget.ceiling);
      expect(states).toBeGreaterThan(budget.ceiling / 2);
      expect(points).toBeLessThanOrEqual(gridPoints);
    },
    largeRoutingTimeout,
  );

  it(
    'merges grid lines to keep the grid within its points on a drawing with a thousand boxes',
    () => {
      const model = scattered(1000, 1000, 3, 6000, 4000);
      const budget = { states: 20_000, perFlow: 10, ceiling: 40_000 };
      const { routes, states, points } = routingWork(
        model.diagrams[0],
        model,
        flowsOf(model),
        budget,
      );
      expect(routes.size).toBe(1000);
      expect(storedSlants(routes)).toEqual([]);
      expect(states).toBeLessThanOrEqual(budget.ceiling);
      expect(points).toBeLessThanOrEqual(gridPoints);
    },
    largeRoutingTimeout,
  );

  it(
    'routes across two thousand nested notes behind the drawing on a merged grid',
    () => {
      const model = nestedNotes(2000, 60, 80);
      const { routes, states, points } = routingWork(
        model.diagrams[0],
        model,
        flowsOf(model),
      );
      const layout = laid(
        Result.getOrThrow(setFlowRoutes(model, model.diagrams[0].id, routes)),
      );
      const notes = new Set(
        layout.nodes.flatMap((node) => (node.kind === 'text' ? [node.id] : [])),
      );
      expect(routes.size).toBe(80);
      expect(slanted(layout)).toEqual([]);
      expect(throughOthers(layout, notes)).toEqual([]);
      expect(states).toBeLessThan(1_000_000);
      expect(points).toBeLessThanOrEqual(gridPoints);
    },
    largeRoutingTimeout,
  );
});

const pastLimit = (side: 'right' | 'left' | 'bottom' | 'top'): Model => {
  const { bound } = geometryLimits;
  const sideways = side === 'right' || side === 'left';
  const high = side === 'right' || side === 'bottom';
  const placed = (
    id: string,
    kind: 'process' | 'store' | 'actor',
    along: number,
    length: number,
    reach: number,
  ) => {
    const across = high ? bound - 10 - reach : -bound;
    return sideways
      ? boxAt(id, across, along, kind, { width: reach, height: length })
      : boxAt(id, along, across, kind, { width: length, height: reach });
  };
  return modelWith({
    elements: [
      placed('el-a', 'process', 0, 100, 1990),
      placed('el-c', 'store', 400, 100, 1990),
      placed('el-wall', 'actor', 150, 200, 2990),
      flowFrom('el-f', 'el-a', 'el-c'),
    ],
  });
};

describe('routing beside the edge of the drawing the file can hold', () => {
  it.each(['right', 'left', 'bottom', 'top'] as const)(
    'keeps every bend within the geometry limits where boxes reach the %s limit',
    (side) => {
      const model = pastLimit(side);
      const route = routesOf(model).get(elementId('el-f'));
      const layout = laid(routed(model));
      const { bound } = geometryLimits;
      expect(route).toBeDefined();
      expect(
        route?.waypoints.every(
          ({ x, y }) => Math.abs(x) <= bound && Math.abs(y) <= bound,
        ),
      ).toBe(true);
      expect(segmentsOf(edgeOf(layout, 'el-f')).every(axisAligned)).toBe(true);
      expect(throughOthers(layout)).toEqual([]);
    },
  );
});
