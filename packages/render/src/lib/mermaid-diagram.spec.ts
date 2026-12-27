// @vitest-environment jsdom
import mermaid from 'mermaid';
import {
  boxAt,
  curveBoundary,
  flowBetween,
  flowFrom,
  modelWith,
  sharedModel,
} from '@saerskriven/model/fixtures';
import { mermaidDiagram } from './mermaid-diagram.js';
import { everyGlyphModel, twoDiagramsModel } from '../render.fixtures.js';

const boundary = (id: string, containedElements?: string[]) => ({
  ...curveBoundary(
    id,
    [
      { x: 0, y: 0 },
      { x: 50, y: 50 },
    ],
    id,
  ),
  ...(containedElements === undefined ? {} : { containedElements }),
});

const box = (id: string, x: number, y: number, outOfScope = false) => ({
  ...boundary(id),
  outOfScope,
  shape: {
    kind: 'box',
    position: { x, y },
    size: { width: 400, height: 300 },
  },
});

beforeAll(() => {
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
});

it('parses the committed diagrams with all glyphs and structural placeholders', async () => {
  for (const model of [everyGlyphModel, twoDiagramsModel]) {
    for (const diagram of model.diagrams) {
      const result = mermaidDiagram(model, diagram, 'en-CA');
      expect(await mermaid.parse(result.source)).toBeTruthy();
      expect(result).toEqual(mermaidDiagram(model, diagram, 'en-CA'));
    }
  }
});

it('groups what a boundary is drawn around, with a flow end drawn free inside it', async () => {
  const model = modelWith({
    elements: [
      boxAt('user', 500, 100),
      box('zone', 0, 0, true),
      boxAt('api', 20, 20, 'process'),
      { ...boxAt('note', 20, 150, 'text'), text: 'Inside' },
      {
        ...flowBetween(
          { kind: 'free', position: { x: 300, y: 50 } },
          { kind: 'free', position: { x: 600, y: 50 } },
          [],
        ),
        name: 'callback',
      },
      flowFrom('request', 'user', 'api'),
    ],
  });
  const result = mermaidDiagram(model, model.diagrams[0], 'en-CA');
  expect(result.source.split('\n')).toEqual([
    'flowchart LR',
    'n0["user"]',
    'subgraph n1["zone #40;out of scope#41;"]',
    'n2(("api"))',
    'n3["Note: note#58; Inside"]',
    'free_n4_source["Free endpoint"]',
    'end',
    'free_n4_target["Free endpoint"]',
    'free_n4_source -->|"callback"| free_n4_target',
    'n0 -->|"request"| n2',
    '',
  ]);
  expect(result.notes).toEqual({ boundaries: [], references: [] });
  expect(await mermaid.parse(result.source)).toBeTruthy();
});

it.each([
  ['inside', 600, true],
  ['outside', 680, false],
])(
  'draws the reference to an element of another diagram %s the boundary, as its flow end is',
  (_, x, inside) => {
    const [overview] = sharedModel.diagrams;
    const { source, notes } = mermaidDiagram(
      sharedModel,
      {
        ...overview,
        placements: overview.placements.map((placement) =>
          placement.element === 'charge'
            ? { ...placement, target: { position: { x, y: 210 } } }
            : placement,
        ),
      },
      'en-CA',
    );
    const lines = source.split('\n');
    const reference = lines.findIndex((line) => line.startsWith('ref_'));
    expect(reference).toBeGreaterThan(0);
    expect(reference < lines.indexOf('end')).toBe(inside);
    expect(notes).toEqual({ boundaries: [], references: ['Card vault'] });
  },
);

it('groups the elements a boundary lists beside a flow, which no group can hold', () => {
  const model = modelWith({
    elements: [
      boundary('zone', ['api', 'request']),
      boxAt('api', 0, 0),
      boxAt('user', 0, 0),
      flowFrom('request', 'user', 'api'),
    ],
  });
  const result = mermaidDiagram(model, model.diagrams[0], 'en-CA');
  expect(result.source).toContain('subgraph n0["zone"]\nn1["api"]\nend');
  expect(result.notes.boundaries).toEqual([]);
});

it('names the boundaries left out where two drawn boxes share an element', () => {
  const model = modelWith({
    elements: [
      box('zone-a', 0, 0),
      box('zone-b', 300, 0),
      boxAt('left', 20, 20),
      boxAt('api', 320, 20, 'process', { width: 60, height: 60 }),
      boxAt('right', 500, 20),
    ],
  });
  const result = mermaidDiagram(model, model.diagrams[0], 'en-CA');
  expect(result.source).not.toContain('subgraph');
  expect(result.notes.boundaries).toEqual(['zone-a', 'zone-b']);
});

it('retains nested listed groups and links across them without geometry notes', async () => {
  const model = modelWith({
    elements: [
      boundary('outer', ['inner']),
      boundary('inner', ['api']),
      boxAt('api', 0, 0, 'process'),
      boxAt('user', 0, 0),
      flowFrom('request', 'user', 'api'),
    ],
  });
  const result = mermaidDiagram(model, model.diagrams[0], 'en-CA');
  expect(result.source.match(/^subgraph /gm)).toHaveLength(2);
  expect(result.source).toContain('["outer"]\nsubgraph');
  expect(result.notes).toEqual({ boundaries: [], references: [] });
  expect(await mermaid.parse(result.source)).toBeTruthy();
});

it.each([
  [boundary('zone-a', ['api']), boundary('zone-b', ['api'])],
  [boundary('zone-a', ['zone-b']), boundary('zone-b', ['zone-a'])],
  [boundary('zone-a'), boundary('zone-b', ['zone-a'])],
  [boundary('zone-a', ['request']), boundary('zone-b', [])],
])(
  'flattens unsupported groups and keeps ordinary nodes and flows',
  async (...boundaries) => {
    const model = modelWith({
      elements: [
        ...boundaries,
        boxAt('api', 0, 0),
        boxAt('user', 0, 0),
        flowFrom('request', 'user', 'api'),
      ],
    });
    const result = mermaidDiagram(model, model.diagrams[0], 'en-CA');
    expect(result.source).not.toContain('subgraph');
    expect(result.source).toContain('["api"]');
    expect(result.source).toContain('["user"]');
    expect(result.source).toContain('-->|"request"|');
    expect(result.notes.boundaries).toEqual(['zone-a', 'zone-b']);
    expect(await mermaid.parse(result.source)).toBeTruthy();
  },
);

it('uses distinct free ends and one placeholder per referenced element', async () => {
  const model = modelWith({
    elements: [
      boxAt('api', 0, 0),
      flowFrom('request', 'api', 'api'),
      flowFrom('ref-one', 'api', 'request'),
      flowFrom('ref-two', 'api', 'request'),
      {
        ...flowBetween(
          { kind: 'free', position: { x: 0, y: 0 } },
          { kind: 'free', position: { x: 0, y: 0 } },
          [],
        ),
        bidirectional: true,
        name: '',
      },
    ],
  });
  const result = mermaidDiagram(model, model.diagrams[0], 'en-CA');
  expect(result.source.match(/\["Free endpoint"\]/g)).toHaveLength(2);
  expect(result.source.match(/\["Reference#58; request"\]/g)).toHaveLength(1);
  expect(result.source).toContain('<-->');
  expect(result.notes).toEqual({ boundaries: [], references: ['request'] });
  expect(await mermaid.parse(result.source)).toBeTruthy();
});

it('names an unlabelled flow by its ends where being out of scope gives it a caption', async () => {
  const model = modelWith({
    elements: [
      boxAt('reader', 0, 0, 'actor', undefined, 'Reader'),
      boxAt('studio', 0, 0, 'process', undefined, 'Studio'),
      { ...flowFrom('request', 'reader', 'studio', ''), outOfScope: true },
    ],
  });
  const { source } = mermaidDiagram(model, model.diagrams[0], 'en-CA');
  expect(source).toContain('Flow from Reader to Studio');
  expect(source).not.toContain('request');
  expect(await mermaid.parse(source)).toBeTruthy();
});

it('quotes hostile labels as data without adding graph statements', async () => {
  const hostile =
    'end " ] --> injected [ | ` ``` <script> & #35; %%{init: {}}%%\n新しい Ω';
  const model = modelWith({
    elements: [
      boxAt('end', 0, 0, 'actor', undefined, hostile),
      {
        ...boxAt('unicode-😀', 0, 0, 'store', undefined, 'Store'),
        outOfScope: true,
      },
      { ...boxAt('note', 0, 0, 'text'), text: hostile },
      {
        ...flowFrom('edge', 'end', 'unicode-😀', hostile),
        bidirectional: true,
      },
      {
        ...flowFrom('other-edge', 'end', 'unicode-😀', 'second'),
        outOfScope: true,
      },
    ],
  });
  const result = mermaidDiagram(model, model.diagrams[0], 'en-CA');
  expect(result.source.split('\n')).toHaveLength(7);
  expect(result.source).not.toMatch(/<script>|%%\{|```|\| `|^end$/m);
  expect(result.source).toContain('out of scope');
  expect(result.notes).toEqual({ boundaries: [], references: [] });
  expect(await mermaid.parse(result.source)).toBeTruthy();
});
