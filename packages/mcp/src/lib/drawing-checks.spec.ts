import type { DrawnModelInput } from '@saerskriven/model';
import { drawnFixture, validModel } from '@saerskriven/model/fixtures';
import { drawingChecks, renderDrawingChecks } from './drawing-checks.js';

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

  it('counts the problems and gives a line to each', () => {
    expect(renderDrawingChecks(checks)).toEqual([
      'drawing problems: 4',
      '  diagram "diagram-troubled": the boxes of "actor" and "overlapping" overlap',
      '  diagram "diagram-troubled": flow "through" runs through "store"',
      '  diagram "diagram-bent": flow "dipping" runs through "middle"',
      '  diagram "diagram-troubled": boundary "zone" contains "far", drawn not wholly inside its box',
    ]);
  });

  it('finds nothing in a drawing with no problem', () => {
    expect(renderDrawingChecks(drawingChecks(validModel))).toEqual([
      'drawing problems: 0',
    ]);
  });
});
