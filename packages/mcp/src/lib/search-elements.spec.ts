import { saerskrivenYamlCodec } from '@saerskriven/formats';
import {
  renameElement,
  setElementProperties,
  setFlowDirection,
  setAccent,
  threatCountByElement,
} from '@saerskriven/model';
import {
  diagramId,
  elementId,
  drawnFixture,
  sharedModel,
  validModel,
  validModelFixture,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import {
  answerOf,
  everyRecordTree,
  keptReasonTree,
  refusalOf,
  sharedTree,
  treeHolding,
  twoDiagramsWorkspace,
} from './read-tools.fixtures.js';
import { renderElement } from './element-rows.js';
import { largeModelWorkspace, ownModel } from './large-model.fixtures.js';
import { readNamed } from './reading.js';
import { renderElementSearch, searchElements } from './search-elements.js';
import { searchLimits } from './search.js';
import type { ModelWorkspace } from './workspace.js';

const workspace = twoDiagramsWorkspace();

const model = answerOf(readNamed(workspace, undefined)).model;

const search = (args: Parameters<typeof searchElements>[1]) =>
  answerOf(searchElements(workspace, args));

const matching = (query: string | string[]) =>
  search({ query, response_format: 'concise' }).elements.map(({ id }) => id);

const renderedKind = (
  tree: ModelWorkspace,
  kind: Parameters<typeof searchElements>[1]['kind'],
) =>
  renderElementSearch(
    answerOf(searchElements(tree, { kind, response_format: 'detailed' })),
  );

describe('what saer_find finds among elements', () => {
  it('matches every element of the fixture where nothing narrows it', () => {
    const found = search({ response_format: 'concise' });
    expect(found.counts.matched).toBe(25);
  });

  it('keeps only the kind a call names', () => {
    const found = search({ kind: 'store', response_format: 'concise' });
    expect(found.elements.map((row) => row.kind)).toEqual(
      found.elements.map(() => 'store'),
    );
  });

  it('counts the threats recorded against each element', () => {
    const found = search({ response_format: 'concise' });
    expect(new Map(found.elements.map((row) => [row.id, row.threats]))).toEqual(
      threatCountByElement(model),
    );
  });

  it('counts those still open, and says nothing where none is', () => {
    const found = search({ response_format: 'concise' });
    const open = threatCountByElement({
      ...model,
      threats: model.threats.filter(({ status }) => status === 'open'),
    });
    expect(open.size).toBeGreaterThan(0);
    expect(
      found.elements.map(({ id, openThreats }) => [id, openThreats]),
    ).toEqual(found.elements.map(({ id }) => [id, open.get(id) || undefined]));
  });

  it('matches any one of several texts', () => {
    const [one, other] = [matching('shopper'), matching('catalogue')];
    expect(one.length * other.length).toBeGreaterThan(0);
    expect(new Set(matching(['Shopper', 'catalogue']))).toEqual(
      new Set([...one, ...other]),
    );
  });

  it('adds the geometry of each kind where detail is asked for', () => {
    const [flow] = search({
      kind: 'flow',
      response_format: 'detailed',
    }).elements;
    expect(flow).toHaveProperty('source');
    expect(flow).toHaveProperty('target');
  });

  it('leaves the geometry out of a concise row', () => {
    const [flow] = search({
      kind: 'flow',
      response_format: 'concise',
    }).elements;
    expect(flow).not.toHaveProperty('waypoints');
  });

  it('matches a query without case against the name', () => {
    const upper = search({ query: 'ORDER', response_format: 'concise' });
    const lower = search({ query: 'order', response_format: 'concise' });
    expect(upper.elements.map((row) => row.id)).toEqual(
      lower.elements.map((row) => row.id),
    );
    expect(
      upper.elements.filter((row) => !row.name.toLowerCase().includes('order')),
    ).toEqual([]);
    expect(upper.counts.matched).toBeGreaterThan(0);
  });

  it('cuts a detailed listing at its limit and says the count it matched', () => {
    const found = search({ response_format: 'detailed' });
    expect({
      returned: found.elements.length,
      matched: found.counts.matched,
      next: found.counts.nextOffset,
    }).toEqual({
      returned: searchLimits.detailed,
      matched: 25,
      next: searchLimits.detailed,
    });
  });

  it('carries the rest of a cut listing from the offset it names', () => {
    const first = search({ response_format: 'detailed' });
    const next = search({
      response_format: 'detailed',
      offset: first.counts.nextOffset,
    });
    expect([...first.elements, ...next.elements].map((row) => row.id)).toEqual(
      search({ response_format: 'concise' }).elements.map((row) => row.id),
    );
    expect(next.counts.nextOffset).toBeUndefined();
  });

  it('steers a cut listing toward a narrower query', () => {
    const rendered = renderElementSearch(
      search({ response_format: 'detailed' }),
    );
    expect(rendered.join('\n')).toContain('Narrow it with');
  });

  it('refuses a diagram the model does not hold', () => {
    expect(
      refusalOf(
        searchElements(workspace, {
          diagram: 'Nothing',
          response_format: 'concise',
        }),
      )[0],
    ).toContain('holds no diagram named "Nothing"');
  });
});

describe('what a detailed element row carries per kind', () => {
  const rich = everyRecordTree();

  const detailed = (kind: Parameters<typeof searchElements>[1]['kind']) =>
    answerOf(searchElements(rich, { kind, response_format: 'detailed' }))
      .elements;

  it('carries the text of a canvas note beside its box', () => {
    const [note] = detailed('text');
    expect(note).toMatchObject({
      text: 'Checked against the deployment diagram.',
      size: { width: 200, height: 80 },
    });
  });

  it('carries the shape of a trust boundary and no box', () => {
    const rows = detailed('trust-boundary');
    expect(rows).toMatchObject([
      { shape: { kind: 'box' } },
      { shape: { kind: 'curve' } },
    ]);
    for (const row of rows) expect(row).not.toHaveProperty('position');
  });

  it('renders a free flow endpoint as the position it sits at, and every bend', () => {
    expect(renderedKind(rich, 'flow')).toEqual(
      expect.arrayContaining([
        '    target: free at 280,160',
        '    waypoints: 200,140',
      ]),
    );
  });

  it('renders the geometry of a box and of a curve boundary', () => {
    expect(renderedKind(rich, 'trust-boundary')).toEqual(
      expect.arrayContaining([
        '    shape: box 280,60 sized 520 by 220',
        '    shape: curve through 40,320 then 400,300 then 760,340',
      ]),
    );
  });

  it('says why an out-of-scope element is out of scope', () => {
    const rendered = renderElementSearch(
      answerOf(
        searchElements(rich, { kind: 'store', response_format: 'detailed' }),
      ),
    ).join('\n');
    expect(rendered).toContain('out of scope');
    expect(rendered).toContain('reason out of scope:');
  });

  it('says why an element was out of scope where it is back in scope', () => {
    const rendered = renderedKind(keptReasonTree(), 'store');
    expect(rendered).toContain(
      '    reason out of scope: Managed by the cloud provider.',
    );
    expect(rendered.filter((line) => line.includes(', out of scope'))).toEqual(
      [],
    );
  });

  it('matches a query against the text of a canvas note', () => {
    expect(
      answerOf(
        searchElements(rich, {
          query: 'deployment diagram',
          response_format: 'concise',
        }),
      ).elements.map((row) => row.kind),
    ).toEqual(['text']);
  });

  it('keeps one diagram of a model holding several', () => {
    const found = answerOf(
      searchElements(rich, {
        diagram: 'diagram-empty',
        response_format: 'concise',
      }),
    );
    expect(found.counts.matched).toBe(0);
  });
});

describe('the concise row of a flow', () => {
  const protectedFlow = Result.getOrThrow(
    setElementProperties(validModel, elementId('element-order-flow'), {
      kind: 'flow',
      protocol: 'HTTPS',
      isEncrypted: false,
    }),
  );
  const [labelled] = answerOf(
    searchElements(
      treeHolding(saerskrivenYamlCodec.write(protectedFlow).output),
      { kind: 'flow', response_format: 'concise' },
    ),
  ).elements;

  it('names the element at an attached end, leaves out a free one, and carries its protocol and encryption', () => {
    expect(labelled).toMatchObject({
      source: 'element-customer',
      protocol: 'HTTPS',
      isEncrypted: false,
    });
    expect(labelled).not.toHaveProperty('target');
    expect(labelled).not.toHaveProperty('bidirectional');
  });

  it.each(['concise', 'detailed'] as const)(
    'names the trust boundaries the flow crosses in a %s read, and only on a flow that crosses one',
    (format) => {
      const own = answerOf(
        searchElements(largeModelWorkspace(1), {
          kind: 'flow',
          response_format: format,
        }),
      );
      const rowOf = (id: string) =>
        own.elements.find((row) => row.id === `${id}-s0`);
      const boundary = 'tb-untrusted-s0';
      expect(rowOf('fl-tool-call')).toHaveProperty('crosses', [boundary]);
      expect(rowOf('fl-mcp-core')).not.toHaveProperty('crosses');
      expect(renderElementSearch(own).join('\n')).toMatch(
        new RegExp(`crosses:? ${boundary}`),
      );
    },
  );

  it('says where the flow runs both ways', () => {
    const [row] = answerOf(
      searchElements(
        treeHolding(
          saerskrivenYamlCodec.write(
            Result.getOrThrow(
              setFlowDirection(
                validModel,
                elementId('element-order-flow'),
                true,
              ),
            ),
          ).output,
        ),
        { kind: 'flow', response_format: 'concise' },
      ),
    ).elements;
    expect(row).toHaveProperty('bidirectional', true);
    expect(row === undefined ? [] : renderElement(row)[0]).toContain(
      'between element-customer and a free point',
    );
  });
});

describe('the row of a flow left unlabelled', () => {
  const unlabelled = treeHolding(
    saerskrivenYamlCodec.write(
      Result.getOrThrow(
        renameElement(validModel, elementId('element-order-flow'), ''),
      ),
    ).output,
  );

  const flows = (response_format: 'concise' | 'detailed') =>
    answerOf(searchElements(unlabelled, { kind: 'flow', response_format }));

  it.each(['concise', 'detailed'] as const)(
    'keeps the empty name and names the flow from its ends in a %s row',
    (format) => {
      const [row] = flows(format).elements;
      expect(row).toMatchObject({
        name: '',
        namedFromEnds: 'Flow from Customer to a free point',
      });
      expect(renderElementSearch(flows(format))).toContain(
        `  element-order-flow (flow, ${format === 'concise' ? 'from element-customer to a free point, crosses element-perimeter, ' : ''}threats 1, open 1): Flow from Customer to a free point`,
      );
    },
  );

  it('names a flow a file holds under white space alone from its ends', () => {
    const spaced = treeHolding(
      saerskrivenYamlCodec.write(
        drawnFixture({
          ...validModelFixture,
          diagrams: validModelFixture.diagrams.map((diagram) => ({
            ...diagram,
            elements: diagram.elements.map((element) =>
              element.id === 'element-order-flow'
                ? { ...element, name: ' ' }
                : element,
            ),
          })),
        }),
      ).output,
    );
    const [row] = answerOf(
      searchElements(spaced, { kind: 'flow', response_format: 'concise' }),
    ).elements;
    expect(row).toMatchObject({
      name: ' ',
      namedFromEnds: 'Flow from Customer to a free point',
    });
  });

  it('names an end drawn away from its element by that element', () => {
    const away = treeHolding(
      saerskrivenYamlCodec.write(
        Result.getOrThrow(renameElement(sharedModel, elementId('charge'), '')),
      ).output,
    );
    const [row] = answerOf(
      searchElements(away, {
        element: elementId('charge'),
        diagram: 'overview',
        response_format: 'concise',
      }),
    ).elements;
    expect(row?.namedFromEnds).toBe('Flow from Payments API to Card vault');
  });

  it('names a flow with a name by its name alone', () => {
    expect(
      search({ kind: 'flow', response_format: 'concise' }).elements.filter(
        (row) => 'namedFromEnds' in row,
      ),
    ).toEqual([]);
  });
});

describe('the accent of an element row', () => {
  const accented = treeHolding(
    saerskrivenYamlCodec.write(
      Result.getOrThrow(
        setAccent(
          validModel,
          validModel.diagrams[0].id,
          [elementId('element-api')],
          's2',
        ),
      ),
    ).output,
  );

  it('carries the accent of the element holding one in a concise row and its line', () => {
    const found = answerOf(
      searchElements(accented, { response_format: 'concise' }),
    );
    expect(
      found.elements.flatMap((row) =>
        'accent' in row ? [{ id: row.id, accent: row.accent }] : [],
      ),
    ).toEqual([{ id: 'element-api', accent: 's2' }]);
    expect(renderElementSearch(found).join('\n')).toContain('accent s2');
  });
});

describe('the row of an element on more than one diagram', () => {
  const shared = sharedTree();

  const rows = (args: Parameters<typeof searchElements>[1]) =>
    answerOf(searchElements(shared, args));

  it('is one match, drawn from the first diagram, listing every diagram it is on, where an element on one diagram names that one alone', () => {
    const found = rows({ response_format: 'concise' });
    expect(found.counts.matched).toBe(sharedModel.elements.length);
    expect(
      found.elements.filter(({ id }) => id === 'payments-api'),
    ).toMatchObject([
      {
        diagram: 'overview',
        diagrams: ['overview', 'payments'],
        accent: 's1',
        threats: 1,
      },
    ]);
    expect(
      found.elements.find(({ id }) => id === 'card-vault')?.diagrams,
    ).toBeUndefined();
  });

  it('names the other diagrams in its line', () => {
    const lines = renderElementSearch(rows({ response_format: 'concise' }));
    expect(lines.find((line) => line.startsWith('  payments-api '))).toContain(
      'diagram overview, also on payments,',
    );
    expect(
      lines.find((line) => line.startsWith('  card-vault ')),
    ).not.toContain('also on');
    const within = renderElementSearch(
      rows({ response_format: 'concise', diagram: 'overview' }),
    );
    expect(within.find((line) => line.startsWith('  payments-api '))).toContain(
      'process, on overview and payments,',
    );
  });

  it('joins the other diagrams apart from the facts around them', () => {
    const [line] = renderElement({
      id: elementId('relay'),
      diagram: diagramId('first'),
      diagrams: ['first', 'second', 'third'].map(diagramId),
      kind: 'process',
      name: 'Relay',
      threats: 0,
    });
    expect(line).toContain(
      'diagram first, also on second and third, threats 0',
    );
  });

  it('is drawn from the diagram a search keeps, which it need not name, with its geometry and accent there', () => {
    const [row] = rows({
      element: elementId('payments-api'),
      diagram: 'payments',
      response_format: 'detailed',
    }).elements;
    expect(row).not.toHaveProperty('diagram');
    expect(row).toMatchObject({
      diagrams: ['overview', 'payments'],
      position: { x: 240, y: 100 },
    });
    expect(row).not.toHaveProperty('accent');
  });
});

describe('a search by structure', () => {
  const own = largeModelWorkspace(1);
  const ids = (
    args: Omit<Parameters<typeof searchElements>[1], 'response_format'>,
  ) =>
    answerOf(
      searchElements(own, { response_format: 'concise', ...args }),
    ).elements.map(({ id }) => id);

  it('finds the flows into and out of one element', () => {
    expect(ids({ touches: elementId('el-main-s0') })).toEqual([
      'fl-bridge-main-s0',
      'fl-main-fs-s0',
    ]);
  });

  it('finds what a trust boundary holds, and the flows that cross it', () => {
    expect(ids({ within: elementId('tb-desktop-s0') })).toEqual(['el-main-s0']);
    expect(ids({ crosses: elementId('tb-untrusted-s0') })).toEqual([
      'fl-tool-call-s0',
      'fl-renderer-bridge-s0',
    ]);
  });

  it('matches an exact id inside a boundary and not the ids that share its start', () => {
    const held = ids({
      within: elementId('tb-saerskriven-s0'),
      kind: 'process',
    });
    expect(held).toContain('el-read-s0');
    expect(held.every((id) => id.endsWith('-s0'))).toBe(true);
  });

  it('keeps several exact ids in one call', () => {
    expect(
      ids({ elements: [elementId('el-main-s0'), elementId('fl-open-s0')] }),
    ).toEqual(['fl-open-s0', 'el-main-s0']);
  });

  it('matches nothing for an id that is no trust boundary', () => {
    expect(ids({ within: elementId('el-main-s0') })).toEqual([]);
    expect(ids({ crosses: elementId('nowhere') })).toEqual([]);
  });

  it('names the structural filters among the ones that narrow a long result', () => {
    const rendered = renderElementSearch(
      answerOf(searchElements(own, { response_format: 'detailed' })),
    ).join('\n');
    expect(rendered).toContain('`touches`, `within`, `crosses`');
  });
});

describe('a search by structure of what the file lists', () => {
  const own = ownModel();
  const listed = treeHolding(
    saerskrivenYamlCodec.write({
      ...own,
      elements: own.elements.map((element) =>
        element.id === 'tb-desktop' && element.kind === 'trust-boundary'
          ? { ...element, containedElements: [elementId('el-read')] }
          : element,
      ),
    }).output,
  );
  const within = (diagram?: string) =>
    answerOf(
      searchElements(listed, {
        response_format: 'concise',
        within: elementId('tb-desktop'),
        ...(diagram === undefined ? {} : { diagram }),
      }),
    ).elements.map(({ id }) => id);

  it('counts every id the file lists where no diagram is named', () => {
    expect(within()).toEqual(['el-read', 'el-main']);
  });

  it('counts a listed id only where the named diagram draws the boundary', () => {
    expect(within('read-and-render')).toEqual([]);
    expect(within('agent-and-desktop')).toEqual(['el-main']);
  });
});
