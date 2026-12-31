import type { Model, Point, Size } from '@saerskriven/model';
import {
  attached,
  boxAt,
  elementId,
  flowBetween,
  flowFrom,
  modelWith,
} from '@saerskriven/model/fixtures';
import { layoutOf } from './canvas.fixtures.js';
import {
  flowEndSpacing,
  pointOnSide,
  spreadFlowEnds,
  type SpreadEnd,
} from './flow-spread.js';
import type { HandleSide, NodeBox } from './handles.js';
import { layoutDuringMove, reanchoredFlow } from './layout-move.js';
import type { CanvasEdge, CanvasLayout } from './layout.js';

const box: NodeBox = {
  position: { x: 0, y: 0 },
  size: { width: 200, height: 600 },
};

const edgeOf = (layout: CanvasLayout, id: string): CanvasEdge => {
  const found = layout.edges.find((edge) => edge.id === id);
  if (found === undefined) {
    throw new Error(`No edge ${id} in the layout`);
  }
  return found;
};

const spokes = [0, 130, 260, 390, 520];

const hubModel = (
  kind: string,
  hubSize = { width: 200, height: 600 },
  order: readonly number[] = [0, 1, 2, 3, 4],
  hubAt: Point = { x: 0, y: 0 },
): Model =>
  modelWith({
    elements: [
      boxAt('el-hub', hubAt.x, hubAt.y, kind, hubSize),
      ...spokes.map((y, index) =>
        boxAt(`el-spoke-${String(index)}`, 500, y, 'process', {
          width: 200,
          height: 70,
        }),
      ),
      ...order.map((index) =>
        flowFrom(
          `el-to-${String(index)}`,
          'el-hub',
          `el-spoke-${String(index)}`,
        ),
      ),
    ],
  });

const boxId = elementId('el-box');

const end = (
  flow: string,
  toward: number,
  side: HandleSide = 'right',
): SpreadEnd => ({
  element: boxId,
  side,
  toward: { x: 900, y: toward },
  flow: elementId(flow),
  end: 'source',
});

type Segment = readonly [Point, Point];

const turn = (p: Point, q: Point, r: Point) =>
  (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);

const cross = ([a, b]: Segment, [c, d]: Segment): boolean =>
  turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

const pairAt = (at: Point) =>
  layoutOf(
    modelWith({
      elements: [
        boxAt('el-a', 0, 0, 'actor', { width: 100, height: 100 }),
        boxAt('el-b', at.x, at.y, 'actor', { width: 100, height: 100 }),
        flowFrom('el-f1', 'el-a', 'el-b'),
        flowFrom('el-f2', 'el-b', 'el-a'),
      ],
    }),
  );

const lineOf = (layout: CanvasLayout, id: string): Segment => {
  const edge = edgeOf(layout, id);
  return [edge.source, edge.target];
};

const boxesOfHeight = (height: number) =>
  new Map([
    [boxId, { position: { x: 0, y: 0 }, size: { width: 200, height } }],
  ]);

const hubEnds = (layout: CanvasLayout) =>
  spokes.map((_, index) => edgeOf(layout, `el-to-${String(index)}`).source);

describe('pointOnSide', () => {
  it('gives the middle of the side where there is no spread', () => {
    expect(pointOnSide(box, 'right', undefined)).toEqual({ x: 200, y: 300 });
  });

  it('measures the fraction from the top or the left end of the side', () => {
    const spread = { fraction: 0.25, ellipse: false };
    expect(pointOnSide(box, 'left', spread)).toEqual({ x: 0, y: 150 });
    expect(pointOnSide(box, 'bottom', spread)).toEqual({ x: 50, y: 600 });
  });

  it('puts the middle of an ellipse side on its box', () => {
    expect(pointOnSide(box, 'top', { fraction: 0.5, ellipse: true })).toEqual({
      x: 100,
      y: 0,
    });
  });

  it('puts a spread end on an ellipse where the outline is, within the arc of its side', () => {
    const point = pointOnSide(box, 'right', { fraction: 0.25, ellipse: true });
    const onOutline =
      ((point.x - 100) / 100) ** 2 + ((point.y - 300) / 300) ** 2;
    expect(point.y).toBeCloseTo(300 - 600 / Math.SQRT2 / 4);
    expect(onOutline).toBeCloseTo(1);
  });

  it('ends the arc of a side on an ellipse where the outline meets the diagonals', () => {
    const corner = pointOnSide(box, 'right', { fraction: 0, ellipse: true });
    expect(corner.x).toBeCloseTo(100 + 100 / Math.SQRT2);
    expect(corner.y).toBeCloseTo(300 - 300 / Math.SQRT2);
  });
});

describe('spreadFlowEnds', () => {
  const boxes = new Map([[boxId, box]]);

  it('leaves an end alone on its side at the middle', () => {
    expect(spreadFlowEnds([end('el-a', 0)], boxes, new Set())).toEqual([
      undefined,
    ]);
  });

  it('spaces ends evenly, in the order of where they head', () => {
    expect(
      spreadFlowEnds(
        [end('el-a', 500), end('el-b', 0), end('el-c', 250)],
        boxes,
        new Set(),
      ).map((spread) => spread?.fraction),
    ).toEqual([0.75, 0.25, 0.5]);
  });

  it('orders ends with one heading by their flow ids', () => {
    expect(
      spreadFlowEnds([end('el-b', 0), end('el-a', 0)], boxes, new Set()).map(
        (spread) => spread?.fraction,
      ),
    ).toEqual([2 / 3, 1 / 3]);
  });

  it('orders ends by the angle they head away at, not where they head to', () => {
    const steep = { ...end('el-a', 0), toward: { x: 210, y: 500 } };
    const shallow = { ...end('el-b', 0), toward: { x: 900, y: 600 } };
    expect(
      spreadFlowEnds([steep, shallow], boxes, new Set()).map(
        (spread) => spread?.fraction,
      ),
    ).toEqual([2 / 3, 1 / 3]);
  });

  it('spreads the ends of each side apart from those of another', () => {
    expect(
      spreadFlowEnds(
        [end('el-a', 0), end('el-b', 0, 'top'), end('el-c', 0)],
        boxes,
        new Set(),
      ).map((spread) => spread?.fraction),
    ).toEqual([1 / 3, undefined, 2 / 3]);
  });

  it('draws every end at the middle of a side too short to space them', () => {
    const short = boxesOfHeight(flowEndSpacing * 3 - 1);
    expect(
      spreadFlowEnds([end('el-a', 0), end('el-b', 9)], short, new Set()),
    ).toEqual([undefined, undefined]);
  });

  it('spreads two ends on a side just long enough to space them', () => {
    const exact = boxesOfHeight(flowEndSpacing * 3);
    expect(
      spreadFlowEnds([end('el-a', 0), end('el-b', 9)], exact, new Set()).map(
        (spread) => spread?.fraction,
      ),
    ).toEqual([1 / 3, 2 / 3]);
  });
});

describe('ends that share a side in a laid-out diagram', () => {
  it('spreads the five ends on the hub, the first spoke highest', () => {
    const ends = hubEnds(layoutOf(hubModel('actor')));
    expect(ends).toEqual([100, 200, 300, 400, 500].map((y) => ({ x: 200, y })));
  });

  it('puts them on the outline of a hub drawn as a process', () => {
    const ends = hubEnds(layoutOf(hubModel('process')));
    ends.forEach((point, index) => {
      expect(point.y).toBeCloseTo(
        300 + ((index + 1) / 6 - 0.5) * (600 / Math.SQRT2),
      );
    });
    for (const point of ends) {
      expect(
        ((point.x - 100) / 100) ** 2 + ((point.y - 300) / 300) ** 2,
      ).toBeCloseTo(1);
    }
    expect(ends[2]).toEqual({ x: 200, y: 300 });
  });

  it('lays out the same whatever order the model holds the flows in', () => {
    expect(
      hubEnds(layoutOf(hubModel('actor', undefined, [4, 2, 0, 3, 1]))),
    ).toEqual(hubEnds(layoutOf(hubModel('actor'))));
  });

  it('draws them at the middle of a hub too short to space them', () => {
    const ends = hubEnds(
      layoutOf(
        hubModel('actor', { width: 200, height: flowEndSpacing * 6 - 1 }),
      ),
    );
    expect(new Set(ends.map((point) => point.y))).toEqual(
      new Set([(flowEndSpacing * 6 - 1) / 2]),
    );
  });

  it('spreads pinned ends with the ends that follow the route', () => {
    const layout = layoutOf(
      modelWith({
        elements: [
          boxAt('el-hub', 0, 0, 'actor', { width: 200, height: 600 }),
          boxAt('el-up', 500, 0),
          boxAt('el-down', 500, 520),
          flowFrom('el-a', 'el-hub', 'el-up'),
          {
            ...flowBetween(
              { ...attached('el-hub'), side: 'right' },
              attached('el-down'),
              [],
            ),
            id: 'el-b',
          },
        ],
      }),
    );
    expect([
      edgeOf(layout, 'el-a').source,
      edgeOf(layout, 'el-b').source,
    ]).toEqual([
      { x: 200, y: 200 },
      { x: 200, y: 400 },
    ]);
  });

  it('leaves a free end where it is and out of the spread', () => {
    const layout = layoutOf(
      modelWith({
        elements: [
          boxAt('el-hub', 0, 0, 'actor', { width: 200, height: 600 }),
          boxAt('el-up', 500, 0),
          flowFrom('el-a', 'el-hub', 'el-up'),
          {
            ...flowBetween(
              attached('el-hub'),
              { kind: 'free', position: { x: 700, y: 560 } },
              [],
            ),
            id: 'el-b',
          },
        ],
      }),
    );
    expect(edgeOf(layout, 'el-b').target).toEqual({ x: 700, y: 560 });
    expect(edgeOf(layout, 'el-a').sourceSpread?.fraction).toBe(1 / 3);
  });

  it('spreads both ends of two flows that run between the same boxes', () => {
    const layout = layoutOf(
      modelWith({
        elements: [
          boxAt('el-left', 0, 0),
          boxAt('el-right', 400, 0),
          flowFrom('el-a', 'el-left', 'el-right'),
          flowFrom('el-b', 'el-right', 'el-left'),
        ],
      }),
    );
    const one = edgeOf(layout, 'el-a');
    const other = edgeOf(layout, 'el-b');
    expect(one.source.y).not.toBe(other.target.y);
    expect(one.target.y).not.toBe(other.source.y);
  });
});

const facingFlow = (
  id: string,
  source: string,
  target: string,
  sides: readonly [HandleSide, HandleSide] = ['right', 'left'],
  waypoints: readonly Point[] = [],
) => ({
  ...flowBetween(
    { ...attached(source), side: sides[0] },
    { ...attached(target), side: sides[1] },
    waypoints,
  ),
  id,
});

const slope = ({ source, target }: CanvasEdge): number =>
  Math.abs(target.y - source.y);

describe('a pinned flow with no bends whose ends are nearly in line', () => {
  const size = { width: 120, height: 80 };
  const offBy = (step: number, ...flows: readonly unknown[]): CanvasLayout =>
    layoutOf(
      modelWith({
        elements: [
          boxAt('el-one', 0, 0, 'actor', size),
          boxAt('el-two', 300, step, 'process', size),
          ...flows,
        ],
      }),
    );

  it('runs straight, the end on the process on its outline', () => {
    const edge = edgeOf(
      offBy(9, facingFlow('el-a', 'el-one', 'el-two')),
      'el-a',
    );
    expect(slope(edge)).toBeCloseTo(0);
    expect(edge.source).toEqual({ x: 120, y: 40 });
    expect(
      ((edge.target.x - 360) / 60) ** 2 + ((edge.target.y - 49) / 40) ** 2,
    ).toBeCloseTo(1);
  });

  it('runs straight beside its reply, a side still shared with room between them', () => {
    const layout = offBy(
      5,
      facingFlow('el-a', 'el-one', 'el-two'),
      facingFlow('el-b', 'el-two', 'el-one', ['left', 'right']),
    );
    const [first, reply] = [edgeOf(layout, 'el-a'), edgeOf(layout, 'el-b')];
    expect([slope(first), slope(reply)]).toEqual([
      expect.closeTo(0),
      expect.closeTo(0),
    ]);
    expect(Math.abs(first.source.y - reply.target.y)).toBeGreaterThanOrEqual(
      flowEndSpacing,
    );
  });

  it.each([
    [
      'ten units out of line',
      offBy(10, facingFlow('el-a', 'el-one', 'el-two')),
    ],
    ['on no pinned side', offBy(9, flowFrom('el-a', 'el-one', 'el-two'))],
    [
      'on sides that face away',
      offBy(9, facingFlow('el-a', 'el-one', 'el-two', ['left', 'right'])),
    ],
    [
      'with a bend',
      offBy(
        9,
        facingFlow(
          'el-a',
          'el-one',
          'el-two',
          ['right', 'left'],
          [{ x: 200, y: 200 }],
        ),
      ),
    ],
  ])('keeps its ends at the middle of their sides %s', (_name, layout) => {
    const edge = edgeOf(layout, 'el-a');
    expect(slope(edge)).toBeGreaterThanOrEqual(9);
  });

  it('stays straight while a box is dragged within ten units, and lets go past them', () => {
    const settled = offBy(0, facingFlow('el-a', 'el-one', 'el-two'));
    const draggedTo = (y: number): CanvasEdge =>
      edgeOf(
        layoutDuringMove(
          settled,
          new Map([[elementId('el-two'), { position: { x: 300, y }, size }]]),
          new Set(),
          { x: 0, y: 0 },
        ),
        'el-a',
      );
    expect(slope(draggedTo(9))).toBeCloseTo(0);
    expect(draggedTo(12)).toMatchObject({
      source: { x: 120, y: 40 },
      target: { x: 300, y: 52 },
    });
  });

  it('keeps them where the ends beside them leave no room', () => {
    const crowd = Array.from(
      { length: 3 },
      (_, index) => `el-${String(index)}`,
    );
    const layout = layoutOf(
      modelWith({
        elements: [
          boxAt('el-one', 0, 0, 'actor', { width: 120, height: 68 }),
          boxAt('el-two', 300, 8, 'actor', { width: 120, height: 68 }),
          ...crowd.map((id) => facingFlow(id, 'el-one', 'el-two')),
        ],
      }),
    );
    expect(crowd.map((id) => slope(edgeOf(layout, id)))).toEqual([8, 8, 8]);
  });
});

describe('a request and its reply between two elements', () => {
  it.each([
    {
      name: 'diagonally apart, on sides at right angles',
      at: { x: 130, y: 130 },
    },
    { name: 'further apart diagonally', at: { x: 200, y: 200 } },
    { name: 'up and to the right', at: { x: 130, y: -130 } },
    { name: 'facing each other', at: { x: 300, y: 0 } },
    { name: 'facing each other, offset', at: { x: 250, y: 150 } },
  ])('do not cross when they are $name', ({ at }) => {
    const layout = pairAt(at);
    expect(cross(lineOf(layout, 'el-f1'), lineOf(layout, 'el-f2'))).toBe(false);
    expect(edgeOf(layout, 'el-f1').sourceSpread).toBeDefined();
  });
});

describe('a spread end during a gesture', () => {
  const settled = edgeOf(layoutOf(hubModel('actor')), 'el-to-0');
  const spoke = {
    position: { x: 500, y: 0 },
    size: { width: 200, height: 70 },
  };

  it('keeps its place along the side while its box moves', () => {
    const moved = reanchoredFlow(
      settled,
      { position: { x: 0, y: 10 }, size: box.size },
      spoke,
    );
    expect(moved.source).toEqual({ x: 200, y: 110 });
    expect(moved.sourceSpread).toEqual(settled.sourceSpread);
  });

  it('goes to the middle of another side it moves to', () => {
    const moved = reanchoredFlow(
      settled,
      { position: { x: 0, y: 700 }, size: box.size },
      spoke,
    );
    expect(moved.sourceSide).toBe('top');
    expect(moved.source).toEqual({ x: 100, y: 700 });
    expect(moved.sourceSpread).toBeUndefined();
  });
});

const apart = (one: Size, at: Point, other: Size): boolean =>
  at.x >= one.width + 20 ||
  at.x + other.width + 20 <= 0 ||
  at.y >= one.height + 20 ||
  at.y + other.height + 20 <= 0;

const seeded = (seed: number) => {
  let state = seed;
  return (low: number, high: number): number => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return low + Math.floor((state / 2_147_483_648) * (high - low));
  };
};

describe('several flows between two elements', () => {
  // 1,500 layouts take two seconds with coverage on an unloaded machine, and
  // took ten on a CI runner.
  it('never cross, whatever the sizes, the placement and how many', () => {
    const draw = seeded(925);
    const crossings: string[] = [];
    for (let trial = 0; trial < 1500; trial += 1) {
      const count = draw(2, 11);
      const at = { x: draw(-400, 400), y: draw(-400, 400) };
      const first = { width: draw(40, 240), height: draw(40, 240) };
      const second = { width: draw(40, 240), height: draw(40, 240) };
      if (!apart(first, at, second)) {
        continue;
      }
      const layout = layoutOf(
        modelWith({
          elements: [
            boxAt('el-a', 0, 0, trial % 3 === 2 ? 'actor' : 'process', first),
            boxAt(
              'el-b',
              at.x,
              at.y,
              trial % 2 === 0 ? 'store' : 'process',
              second,
            ),
            ...Array.from({ length: count }, (_, index) =>
              index % 2 === 0
                ? flowFrom(`el-f${String(index)}`, 'el-a', 'el-b')
                : flowFrom(`el-f${String(index)}`, 'el-b', 'el-a'),
            ),
          ],
        }),
      );
      const lines = layout.edges.map((edge): Segment => [
        edge.source,
        edge.target,
      ]);
      lines.forEach((line, one) => {
        lines.slice(one + 1).forEach((other) => {
          if (cross(line, other)) {
            crossings.push(`trial ${String(trial)}`);
          }
        });
      });
    }
    expect(crossings).toEqual([]);
  }, 60_000);

  it('lie side by side across the shared heading, three to a store below and to the left', () => {
    const layout = layoutOf(
      modelWith({
        elements: [
          boxAt('el-a', 0, 0, 'process', { width: 120, height: 120 }),
          boxAt('el-b', -140, 140, 'store', { width: 120, height: 120 }),
          flowFrom('el-f0', 'el-a', 'el-b'),
          flowFrom('el-f1', 'el-b', 'el-a'),
          flowFrom('el-f2', 'el-a', 'el-b'),
        ],
      }),
    );
    const lines = ['el-f0', 'el-f1', 'el-f2'].map((id) => lineOf(layout, id));
    expect(cross(lines[0], lines[1])).toBe(false);
    expect(cross(lines[1], lines[2])).toBe(false);
    expect(cross(lines[0], lines[2])).toBe(false);
  });
});

const sides = ['top', 'right', 'bottom', 'left'] as const;

const sharedSides = (one: CanvasEdge, other: CanvasEdge) =>
  flowEndsOf(one).flatMap((mine) =>
    flowEndsOf(other)
      .filter(
        (theirs) =>
          mine.element !== undefined &&
          mine.element === theirs.element &&
          mine.side === theirs.side,
      )
      .map((theirs) => [mine, theirs] as const),
  );

const flowEndsOf = (edge: CanvasEdge) => [
  {
    element: edge.sourceElement,
    side: edge.sourceSide,
    at: edge.source,
    far: edge.target,
  },
  {
    element: edge.targetElement,
    side: edge.targetSide,
    at: edge.target,
    far: edge.source,
  },
];

const clear = (
  boxes: readonly { readonly at: Point; readonly size: Size }[],
): boolean =>
  boxes.every((one, index) =>
    boxes
      .slice(index + 1)
      .every((other) =>
        apart(
          one.size,
          { x: other.at.x - one.at.x, y: other.at.y - one.at.y },
          other.size,
        ),
      ),
  );

const pinnedBeside = (pinned: string, routed: string) =>
  layoutOf(
    modelWith({
      elements: [
        boxAt('el-a', 0, 0, 'actor', { width: 100, height: 100 }),
        boxAt('el-b', 130, 20, 'actor', { width: 100, height: 60 }),
        {
          ...flowBetween(
            attached('el-a'),
            { ...attached('el-b'), side: 'top' },
            [],
          ),
          id: pinned,
        },
        flowFrom(routed, 'el-a', 'el-b'),
      ],
    }),
  );

describe('flows that share a side of an element', () => {
  it('meet a pinned end on another side without crossing, whichever flow is first', () => {
    for (const layout of [
      pinnedBeside('el-f1', 'el-f2'),
      pinnedBeside('el-f2', 'el-f1'),
    ]) {
      expect(cross(lineOf(layout, 'el-f1'), lineOf(layout, 'el-f2'))).toBe(
        false,
      );
    }
  });

  it('never cross where trading their places on the side would part them, loops beside them or not', () => {
    const draw = seeded(930);
    const kinds = ['process', 'store', 'actor'];
    const crossings: string[] = [];
    for (let trial = 0; trial < 600; trial += 1) {
      const elements = ['el-a', 'el-b', 'el-c'].map((id) => ({
        id,
        at: { x: draw(-400, 400), y: draw(-400, 400) },
        size: { width: draw(40, 240), height: draw(40, 240) },
        kind: kinds[draw(0, 3)],
      }));
      if (!clear(elements)) {
        continue;
      }
      const endAt = (element: number) =>
        draw(0, 3) === 0
          ? { ...attached(elements[element].id), side: sides[draw(0, 4)] }
          : attached(elements[element].id);
      const flows = Array.from({ length: draw(3, 9) }, (_, index) => {
        const source = draw(0, 3);
        const step = draw(1, 3);
        return {
          ...flowBetween(endAt(source), endAt((source + step) % 3), []),
          id: `el-f${String(index)}`,
        };
      });
      const loops = Array.from({ length: trial % 3 }, (_, index) => {
        const element = draw(0, 3);
        return {
          ...flowBetween(endAt(element), endAt(element), []),
          id: `el-loop${String(index)}`,
        };
      });
      const { edges } = layoutOf(
        modelWith({
          elements: [
            ...elements.map(({ id, at, size, kind }) =>
              boxAt(id, at.x, at.y, kind, size),
            ),
            ...flows,
            ...loops,
          ],
        }),
      );
      const straight = edges.filter(
        (edge) => edge.sourceElement !== edge.targetElement,
      );
      straight.forEach((one, index) => {
        straight.slice(index + 1).forEach((other) => {
          for (const [mine, theirs] of sharedSides(one, other)) {
            if (
              cross([mine.at, mine.far], [theirs.at, theirs.far]) &&
              !cross([theirs.at, mine.far], [mine.at, theirs.far])
            ) {
              crossings.push(
                `trial ${String(trial)}: ${one.id} and ${other.id}`,
              );
            }
          }
        });
      });
    }
    expect(crossings).toEqual([]);
  });
});

describe('ends on two sides of a process that meet at a corner', () => {
  it('keep their room apart and their flows uncrossed', () => {
    const layout = layoutOf(
      modelWith({
        elements: [
          boxAt('el-hub', 0, 0, 'process', { width: 240, height: 240 }),
          ...Array.from({ length: 6 }, (_, index) =>
            boxAt(`el-right-${String(index)}`, 900, -900 + 260 * index),
          ),
          ...Array.from({ length: 6 }, (_, index) =>
            boxAt(`el-above-${String(index)}`, -600 + 260 * index, -900),
          ),
          ...Array.from({ length: 6 }, (_, index) =>
            flowFrom(
              `el-fr${String(index)}`,
              'el-hub',
              `el-right-${String(index)}`,
            ),
          ),
          ...Array.from({ length: 6 }, (_, index) =>
            flowFrom(
              `el-fa${String(index)}`,
              'el-hub',
              `el-above-${String(index)}`,
            ),
          ),
        ],
      }),
    );
    const starts = layout.edges.map((edge) => edge.source);
    const close = starts.flatMap((one, index) =>
      starts
        .slice(index + 1)
        .filter(
          (other) =>
            Math.hypot(one.x - other.x, one.y - other.y) <
            flowEndSpacing - 1e-9,
        ),
    );
    expect(close).toEqual([]);
    const lines = layout.edges.map((edge): Segment => [
      edge.source,
      edge.target,
    ]);
    const crossing = lines.flatMap((line, index) =>
      lines.slice(index + 1).filter((other) => cross(line, other)),
    );
    expect(crossing).toEqual([]);
  });
});

describe('a spread through a drag and after it', () => {
  it('draws the ends during a drag where the settled layout puts them', () => {
    const before = layoutOf(hubModel('process'));
    const hub = elementId('el-hub');
    const by = { x: 40, y: 260 };
    const live = layoutDuringMove(
      before,
      new Map(
        before.nodes.map((node) => [
          node.id,
          node.id === hub
            ? { position: by, size: node.size }
            : { position: node.position, size: node.size },
        ]),
      ),
      new Set([hub]),
      by,
    );
    const after = layoutOf(hubModel('process', undefined, undefined, by));
    expect(
      live.edges.map(({ source, target, sourceSide, sourceSpread }) => ({
        source,
        target,
        sourceSide,
        sourceSpread,
      })),
    ).toEqual(
      after.edges.map(({ source, target, sourceSide, sourceSpread }) => ({
        source,
        target,
        sourceSide,
        sourceSpread,
      })),
    );
  });
});
