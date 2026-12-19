import {
  elementIdSchema,
  type DrawnModelInput,
  type Model,
} from '@saerskriven/model';
import { drawnFixture } from '@saerskriven/model/fixtures';
import { boundaryReachAcross, boundaryReachOn } from './boundary-reach.js';
import { ownModel } from './large-model.fixtures.js';

const model = ownModel();

const diagramNamed = (id: string, of: Model = model) => {
  const found = of.diagrams.find((diagram) => diagram.id === id);
  if (found === undefined) {
    throw new Error(`no diagram ${id}`);
  }
  return found;
};

const relisted = (
  change: (element: Model['elements'][number]) => Model['elements'][number],
): Model => ({
  ...model,
  elements: model.elements.map(change),
});

describe('what a trust boundary holds and what crosses it', () => {
  it('holds what its box draws wholly inside, and is crossed by a flow running into it', () => {
    expect(boundaryReachOn(diagramNamed('read-and-render'), model)).toEqual([
      {
        boundary: 'tb-foreign',
        shape: 'box',
        holds: ['el-author', 'el-model-file', 'fl-authoring'],
        crosses: ['fl-open'],
      },
      {
        boundary: 'tb-saerskriven',
        shape: 'box',
        holds: [
          'el-read',
          'el-model',
          'el-register',
          'el-diagram',
          'el-write',
          'el-limits-note',
          'fl-mapped',
          'fl-prose',
          'fl-geometry',
          'fl-save',
        ],
        crosses: ['fl-open', 'fl-markdown', 'fl-svg', 'fl-written'],
      },
    ]);
  });

  it('holds nothing drawn where it is a curve, and is crossed by the flows that meet it', () => {
    expect(boundaryReachOn(diagramNamed('agent-and-desktop'), model)).toEqual([
      {
        boundary: 'tb-untrusted',
        shape: 'curve',
        holds: [],
        crosses: ['fl-tool-call', 'fl-renderer-bridge'],
      },
      {
        boundary: 'tb-desktop',
        shape: 'box',
        holds: ['el-main'],
        crosses: ['fl-bridge-main', 'fl-main-fs'],
      },
    ]);
  });

  it('adds what the file lists under the boundary and under the flows naming it', () => {
    const listed = relisted((element) => {
      if (element.id === 'tb-untrusted' && element.kind === 'trust-boundary') {
        return {
          ...element,
          containedElements: [elementIdSchema.parse('el-main')],
          crossingFlows: [elementIdSchema.parse('fl-tool-call')],
        };
      }
      return element.id === 'fl-main-fs' && element.kind === 'flow'
        ? {
            ...element,
            trustBoundaryIds: [elementIdSchema.parse('tb-untrusted')],
          }
        : element;
    });
    const [untrusted] = boundaryReachOn(
      diagramNamed('agent-and-desktop', listed),
      listed,
    );
    expect(untrusted).toEqual({
      boundary: 'tb-untrusted',
      shape: 'curve',
      holds: ['el-main'],
      crosses: ['fl-tool-call', 'fl-renderer-bridge', 'fl-main-fs'],
    });
  });

  it('joins what each diagram draws, keyed by the boundary', () => {
    const across = boundaryReachAcross(model, model.diagrams);
    expect([...across.keys()]).toEqual([
      'tb-foreign',
      'tb-saerskriven',
      'tb-untrusted',
      'tb-desktop',
    ]);
    expect(across.get(elementIdSchema.parse('tb-desktop'))?.holds).toEqual([
      'el-main',
    ]);
  });
});

const facts = {
  description: '',
  outOfScope: false,
  reasonOutOfScope: '',
} as const;

const box = (kind: 'actor' | 'process', id: string, x: number) => ({
  ...facts,
  kind,
  id,
  name: id,
  position: { x, y: 70 },
  size: { width: 100, height: 60 },
});

const flow = (id: string, source: string, target: string) => ({
  ...facts,
  kind: 'flow' as const,
  id,
  name: id,
  source: {
    kind: 'attached' as const,
    element: source,
    side: source === 'inside' ? ('right' as const) : ('left' as const),
  },
  target: {
    kind: 'attached' as const,
    element: target,
    side: target === 'inside' ? ('right' as const) : ('left' as const),
  },
  waypoints: [],
  bidirectional: false,
});

const flush: DrawnModelInput = {
  metadata: { title: 'Flush', owner: '', description: '', contributors: [] },
  diagrams: [
    {
      id: 'diagram-flush',
      title: 'Flush',
      elements: [
        box('process', 'inside', 120),
        box('actor', 'outside', 320),
        flow('leaving', 'inside', 'outside'),
        flow('entering', 'outside', 'inside'),
        {
          ...facts,
          kind: 'trust-boundary',
          id: 'zone',
          name: 'Zone',
          shape: {
            kind: 'box',
            position: { x: 0, y: 0 },
            size: { width: 220, height: 200 },
          },
        },
        {
          ...facts,
          kind: 'trust-boundary',
          id: 'line',
          name: 'Line',
          shape: {
            kind: 'curve',
            waypoints: [
              { x: 270, y: -50 },
              { x: 270, y: 300 },
            ],
          },
        },
      ],
    },
  ],
  threats: [],
  lastIssuedThreatNumber: 0,
  mitigations: [],
  assumptions: [],
};

describe('a box whose edge an inside node is drawn flush against', () => {
  const drawn = drawnFixture(flush);
  const [diagram] = drawn.diagrams;
  const reach = diagram === undefined ? [] : boundaryReachOn(diagram, drawn);

  it('holds the node, and is crossed by the flows to and from a node outside', () => {
    expect(reach).toEqual([
      {
        boundary: 'zone',
        shape: 'box',
        holds: ['inside'],
        crosses: ['leaving', 'entering'],
      },
      {
        boundary: 'line',
        shape: 'curve',
        holds: [],
        crosses: ['leaving', 'entering'],
      },
    ]);
  });
});
