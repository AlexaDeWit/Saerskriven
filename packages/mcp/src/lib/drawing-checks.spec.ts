import type { DrawnModelInput } from '@saerskriven/model';
import {
  drawnFixture,
  modelWith,
  validModel,
} from '@saerskriven/model/fixtures';
import {
  checksOf,
  drawingChecks,
  problemsOf,
  problemText,
  type DrawingChecks,
} from './drawing-checks.js';

const facts = {
  description: '',
  outOfScope: false,
  reasonOutOfScope: '',
} as const;

const node = (
  kind: 'actor' | 'process' | 'store',
  id: string,
  x: number,
  y: number,
) => ({
  ...facts,
  kind,
  id,
  name: id,
  position: { x, y },
  size: { width: 100, height: 60 },
});

/**
 * One diagram whose every drawing problem is known: a store drawn between an
 * actor and a process, so the flow joining them runs through it, a process
 * overlapping the actor, and a box boundary listing the actor, which it
 * draws, and the far process, which it does not. A curve boundary lists the
 * far process too and is not checked. Boxes that only touch an edge, the
 * flow's own ends, and a flow running along the store's edge are no problem.
 */
const troubled: DrawnModelInput = {
  metadata: { title: 'Troubled', owner: '', description: '', contributors: [] },
  diagrams: [
    {
      id: 'diagram-troubled',
      title: 'Troubled',
      elements: [
        node('actor', 'actor', 0, 0),
        node('store', 'store', 200, 0),
        node('process', 'process', 400, 0),
        node('process', 'overlapping', 50, -40),
        node('process', 'touching', 0, 60),
        node('process', 'far', 900, 0),
        {
          ...facts,
          kind: 'flow',
          id: 'through',
          name: 'Through the store',
          source: { kind: 'attached', element: 'actor', side: 'right' },
          target: { kind: 'attached', element: 'process', side: 'left' },
          waypoints: [],
          bidirectional: false,
        },
        {
          ...facts,
          kind: 'flow',
          id: 'along',
          name: 'Along the store',
          source: { kind: 'free', position: { x: 200, y: 200 } },
          target: { kind: 'free', position: { x: 300, y: 200 } },
          waypoints: [
            { x: 200, y: 60 },
            { x: 300, y: 60 },
          ],
          bidirectional: false,
        },
        {
          ...facts,
          kind: 'trust-boundary',
          id: 'zone',
          name: 'Zone',
          containedElements: ['actor', 'far', 'along'],
          shape: {
            kind: 'box',
            position: { x: -10, y: -10 },
            size: { width: 600, height: 300 },
          },
        },
        {
          ...facts,
          kind: 'trust-boundary',
          id: 'line',
          name: 'Line',
          containedElements: ['far'],
          shape: {
            kind: 'curve',
            waypoints: [
              { x: 0, y: 400 },
              { x: 400, y: 400 },
            ],
          },
        },
      ],
    },
    {
      id: 'diagram-bent',
      title: 'Bent',
      elements: [
        node('actor', 'sender', 0, 0),
        node('store', 'middle', 200, 0),
        node('process', 'receiver', 400, 0),
        {
          ...facts,
          kind: 'flow',
          id: 'around',
          name: 'Around the store',
          source: { kind: 'attached', element: 'sender', side: 'top' },
          target: { kind: 'attached', element: 'receiver', side: 'top' },
          waypoints: [
            { x: 50, y: -100 },
            { x: 450, y: -100 },
          ],
          bidirectional: false,
        },
        {
          ...facts,
          kind: 'flow',
          id: 'dipping',
          name: 'Dipping into the store',
          source: { kind: 'attached', element: 'sender', side: 'bottom' },
          target: { kind: 'attached', element: 'receiver', side: 'bottom' },
          waypoints: [
            { x: 50, y: 150 },
            { x: 250, y: 30 },
            { x: 450, y: 150 },
          ],
          bidirectional: false,
        },
      ],
    },
  ],
  threats: [],
  lastIssuedThreatNumber: 0,
  mitigations: [],
  assumptions: [],
};

const freeFlow = (
  id: string,
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  waypoints: readonly { readonly x: number; readonly y: number }[] = [],
) => ({
  ...facts,
  kind: 'flow' as const,
  id,
  name: id,
  source: { kind: 'free' as const, position: from },
  target: { kind: 'free' as const, position: to },
  waypoints: [...waypoints],
  bidirectional: false,
});

/**
 * One diagram of flows that cross and labels that lie over something: two
 * flows drawn across each other, two that run along each other for a
 * stretch, two that start at one point and part, which do not cross, a flow
 * drawn inside a store's box, and ten short parallel flows packed so tightly
 * that their labels find no clear spot.
 */
const tangled: DrawnModelInput = {
  ...troubled,
  diagrams: [
    {
      id: 'diagram-tangled',
      title: 'Tangled',
      elements: [
        { ...node('store', 'pond', 0, 0), size: { width: 400, height: 400 } },
        freeFlow('swimming', { x: 150, y: 200 }, { x: 250, y: 200 }),
        freeFlow('down', { x: 600, y: -100 }, { x: 600, y: 100 }),
        freeFlow('across', { x: 500, y: 0 }, { x: 700, y: 0 }),
        freeFlow('fan-a', { x: 900, y: 0 }, { x: 1000, y: 0 }),
        freeFlow('fan-b', { x: 900, y: 0 }, { x: 1000, y: 100 }),
        freeFlow('split-a', { x: 900, y: 500 }, { x: 1100, y: 600 }, [
          { x: 1100, y: 500 },
        ]),
        freeFlow('split-b', { x: 900, y: 500 }, { x: 1000, y: 400 }, [
          { x: 1000, y: 500 },
        ]),
        freeFlow('along-a', { x: 500, y: 300 }, { x: 700, y: 300 }),
        freeFlow('along-b', { x: 600, y: 300 }, { x: 800, y: 300 }),
        ...Array.from({ length: 10 }, (_, index) =>
          freeFlow(
            `packed-${String(index)}`,
            { x: 1200, y: 200 + 2 * index },
            { x: 1240, y: 200 + 2 * index },
          ),
        ),
      ],
    },
  ],
};

const worded = (checks: DrawingChecks) =>
  problemsOf(checks).map((problem) => [
    problem.entry.diagram,
    problemText(problem),
  ]);

describe('the drawing problems of a model', () => {
  const checks = drawingChecks(drawnFixture(troubled));

  it('names each pair of boxes that overlap, and not boxes that touch', () => {
    expect(checks.overlapping).toEqual([
      { diagram: 'diagram-troubled', first: 'actor', second: 'overlapping' },
    ]);
  });

  it("names a box a flow runs through, on each diagram, and not the flow's ends, an edge it runs along or a box its bends go around", () => {
    expect(checks.crossed).toEqual([
      { diagram: 'diagram-troubled', flow: 'through', element: 'store' },
      { diagram: 'diagram-bent', flow: 'dipping', element: 'middle' },
    ]);
  });

  it('names what a box boundary contains and draws outside it, and checks no curve', () => {
    expect(checks.outside).toEqual([
      { diagram: 'diagram-troubled', boundary: 'zone', element: 'far' },
    ]);
  });

  it('words each problem, with the diagram it is on', () => {
    expect(worded(checks)).toEqual([
      ['diagram-troubled', 'the boxes of "actor" and "overlapping" overlap'],
      ['diagram-troubled', 'flow "through" runs through "store"'],
      ['diagram-bent', 'flow "dipping" runs through "middle"'],
      [
        'diagram-troubled',
        'boundary "zone" contains "far", drawn not wholly inside its box',
      ],
    ]);
  });

  it('lists a page of the problems as the checks list them', () => {
    const problems = problemsOf(checks);
    expect(checksOf(problems)).toEqual(checks);
    expect(checksOf(problems.slice(1, 3))).toEqual({
      ...checksOf([]),
      crossed: checks.crossed,
    });
  });

  it('names no crossing flow and no label over anything where there is none', () => {
    expect([checks.flowCrossings, checks.labelOverlaps]).toEqual([[], []]);
  });

  it('finds nothing in a drawing with no problem', () => {
    expect(worded(drawingChecks(validModel))).toEqual([]);
  });
});

describe('the crossing flows and overlapping labels of a model', () => {
  const checks = drawingChecks(drawnFixture(tangled));

  it('names two flows that cross or run along each other, and not two that only share an end or run together from it until they part', () => {
    expect(checks.flowCrossings).toEqual([
      { diagram: 'diagram-tangled', first: 'down', second: 'across' },
      { diagram: 'diagram-tangled', first: 'along-a', second: 'along-b' },
    ]);
  });

  it('names a label over a box that is not one of its flow ends', () => {
    expect(checks.labelOverlaps.filter(({ over }) => over === 'box')).toEqual([
      {
        diagram: 'diagram-tangled',
        flow: 'swimming',
        over: 'box',
        other: 'pond',
      },
    ]);
  });

  it('names labels packed over each other, once a pair', () => {
    const labels = checks.labelOverlaps.filter(({ over }) => over === 'label');
    expect(labels.length).toBeGreaterThan(0);
    expect(
      labels.every(
        ({ flow, other }) =>
          flow.startsWith('packed-') &&
          other.startsWith('packed-') &&
          flow < other,
      ),
    ).toBe(true);
  });

  it('words each of them', () => {
    const problems = worded(checks);
    expect(problems).toEqual(
      expect.arrayContaining(
        [
          'flow "swimming" runs through "pond"',
          'flows "down" and "across" cross',
          'flows "along-a" and "along-b" cross',
          'the label of flow "swimming" lies over the box of "pond"',
        ].map((words) => ['diagram-tangled', words]),
      ),
    );
    expect(problems).toHaveLength(3 + checks.labelOverlaps.length);
  });
});

const checksOver = (note: {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}): DrawingChecks =>
  drawingChecks(
    modelWith({
      elements: [
        {
          ...facts,
          kind: 'text',
          id: 'note',
          name: 'note',
          text: 'Runs in the office',
          position: { x: note.x, y: note.y },
          size: { width: note.width, height: note.height },
        },
        node('store', 'near', 200, 0),
        freeFlow('over', { x: 0, y: 200 }, { x: 600, y: 200 }),
      ],
    }),
  );

describe('a note drawn behind others', () => {
  it('is no problem where a box lies wholly on it, nor are a flow and a label over it', () => {
    const checks = checksOver({
      x: -400,
      y: -400,
      width: 1500,
      height: 1200,
    });
    expect(problemsOf(checks)).toEqual([]);
  });

  it.each([
    ['covers a box in part', { x: 250, y: -50, width: 250, height: 300 }],
    ['is the size of the box', { x: 200, y: 0, width: 100, height: 60 }],
  ])('is still named where it %s', (_name, note) => {
    expect(checksOver(note).overlapping).toHaveLength(1);
  });

  it('is still named where a flow and its label lie over it and no box is on it', () => {
    const checks = checksOver({ x: -400, y: 70, width: 1500, height: 800 });
    expect(checks.crossed.map(({ element }) => element)).toEqual(['note']);
    expect(checks.labelOverlaps.map(({ other }) => other)).toEqual(['note']);
  });
});
