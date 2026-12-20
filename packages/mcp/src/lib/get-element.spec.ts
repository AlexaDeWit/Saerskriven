import { quotedForTerminal, saerskrivenYamlCodec } from '@saerskriven/formats';
import { placeElement, unplaceElement, type Model } from '@saerskriven/model';
import {
  assumptionId,
  committedText,
  diagramId,
  elementId,
} from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { withinBudget } from './budget.js';
import { getElement, renderElementRecord } from './get-element.js';
import { largeModelWorkspace, ownModel } from './large-model.fixtures.js';
import {
  answerOf,
  featureCompleteWorkspace,
  refusalOf,
  treeHolding,
} from './read-tools.fixtures.js';
import { readNamed } from './reading.js';
import { searchElements } from './search-elements.js';

const own = largeModelWorkspace(1);

const read = (args: Parameters<typeof getElement>[1]) =>
  answerOf(getElement(own, args));

describe('one element read with its neighbourhood', () => {
  it('gives a process its record, the boundary holding it, its flows and its threats', () => {
    const main = read({ element: 'el-main-s0' });
    expect(main.element.id).toBe('el-main-s0');
    expect(main.boundaries).toEqual([
      { id: 'tb-desktop-s0', name: 'Electron main process' },
    ]);
    expect(main.links).toEqual([
      expect.objectContaining({
        relation: 'flow',
        id: 'fl-bridge-main-s0',
        direction: 'in',
        other: {
          id: 'el-bridge-s0',
          name: 'Preload and IPC bridge',
          kind: 'process',
        },
        crosses: ['tb-desktop-s0'],
      }),
      expect.objectContaining({
        relation: 'flow',
        id: 'fl-main-fs-s0',
        direction: 'out',
        other: { id: 'el-fs-s0', name: 'Local filesystem', kind: 'store' },
        crosses: ['tb-desktop-s0'],
      }),
    ]);
    expect(main.threats.map(({ id }) => id)).toEqual([
      'th-ipc-s0',
      'th-path-s0',
    ]);
    expect(main.beyond).toBeUndefined();
  });

  it('names the element by its exact name where no id matches', () => {
    expect(read({ element: 'Electron main' }).element.id).toBe('el-main-s0');
  });

  it('gives a flow its two ends and the boundaries it crosses', () => {
    expect(read({ element: 'fl-open-s0' }).links).toEqual([
      {
        relation: 'end',
        end: 'source',
        other: {
          id: 'el-model-file-s0',
          name: 'Threat model file',
          kind: 'store',
        },
      },
      {
        relation: 'end',
        end: 'target',
        other: { id: 'el-read-s0', name: 'Codec read', kind: 'process' },
      },
      {
        relation: 'crosses',
        id: 'tb-foreign-s0',
        name: 'Foreign input',
        kind: 'trust-boundary',
      },
      {
        relation: 'crosses',
        id: 'tb-saerskriven-s0',
        name: 'Saerskriven process',
        kind: 'trust-boundary',
      },
    ]);
  });

  it('gives a trust boundary what it holds and the flows that cross it', () => {
    expect(
      read({ element: 'tb-desktop-s0' }).links.map((link) =>
        link.relation === 'end' ? link.end : [link.relation, link.id],
      ),
    ).toEqual([
      ['holds', 'el-main-s0'],
      ['crossedBy', 'fl-bridge-main-s0'],
      ['crossedBy', 'fl-main-fs-s0'],
    ]);
  });

  it('lists the neighbours of its neighbours at depth 2', () => {
    const deep = read({ element: 'el-main-s0', depth: 2 });
    expect(deep.beyond?.map(({ id }) => id)).toEqual([
      'el-renderer-s0',
      'el-core-s0',
    ]);
    expect(renderElementRecord(deep)).toContain(
      'beyond: "el-renderer-s0" Studio renderer, "el-core-s0" Model core and codecs',
    );
  });

  it('pages the links from an offset', () => {
    const all = read({ element: 'tb-saerskriven-s0' });
    const later = read({ element: 'tb-saerskriven-s0', offset: 5 });
    expect(later.counts.offset).toBe(5);
    expect(later.links).toEqual(all.links.slice(5));
    expect(renderElementRecord(later)).toContain(
      `links: ${String(all.links.length - 5)} of ${String(all.links.length)}, from offset 5.`,
    );
  });

  it('keeps to one diagram, and refuses an element that diagram does not draw', () => {
    expect(
      refusalOf(
        getElement(own, {
          element: 'el-main-s0',
          diagram: 'read-and-render-s0',
        }),
      ),
    ).toEqual([
      'The model holds no element on diagram "read-and-render-s0" with the id or the name "el-main-s0".',
      'Find one with saer_search_elements.',
    ]);
  });

  it('refuses a name no element carries', () => {
    expect(refusalOf(getElement(own, { element: 'nowhere' }))).toContain(
      'Find one with saer_search_elements.',
    );
  });

  it('stays within the read budget on a large model', () => {
    const large = largeModelWorkspace(32);
    expect(
      withinBudget(
        renderElementRecord(
          answerOf(getElement(large, { element: 'el-read-s0', depth: 2 })),
        ),
      ),
    ).toBe(true);
  });
});

const movedModelFile = (): Model => {
  const model = ownModel();
  const placed = Result.getOrThrow(
    placeElement(model, diagramId('agent-and-desktop'), {
      element: elementId('el-model-file'),
      position: { x: 0, y: 0 },
      size: { width: 120, height: 80 },
    }),
  );
  return Result.getOrThrow(
    unplaceElement(
      placed,
      diagramId('read-and-render'),
      elementId('el-model-file'),
    ),
  );
};

describe('an element whose flow is drawn away from its other end', () => {
  const tree = treeHolding(saerskrivenYamlCodec.write(movedModelFile()).output);
  const of = (element: string) =>
    answerOf(getElement(tree, { element, diagram: 'read-and-render' }));

  it('names the element that end attaches to, though the diagram does not place it', () => {
    expect(of('fl-open').links[0]).toEqual({
      relation: 'end',
      end: 'source',
      other: {
        id: 'el-model-file',
        name: 'Threat model file',
        kind: 'store',
      },
    });
    expect(of('el-read').links).toContainEqual(
      expect.objectContaining({
        id: 'fl-open',
        direction: 'in',
        other: {
          id: 'el-model-file',
          name: 'Threat model file',
          kind: 'store',
        },
      }),
    );
  });

  it('finds the flow by that end with `touches`', () => {
    expect(
      answerOf(
        searchElements(tree, {
          response_format: 'concise',
          touches: elementId('el-model-file'),
        }),
      ).elements.map(({ id }) => id),
    ).toEqual(['fl-authoring', 'fl-open']);
  });

  it('reads the flow as leaving the element drawn on the other diagram, with the boundaries it crosses there', () => {
    expect(
      answerOf(getElement(tree, { element: 'el-model-file' })).links,
    ).toContainEqual(
      expect.objectContaining({
        id: 'fl-open',
        direction: 'out',
        other: { id: 'el-read', name: 'Codec read', kind: 'process' },
        crosses: ['tb-foreign', 'tb-saerskriven'],
      }),
    );
  });
});

const listedAcross = (): Model => {
  const model = ownModel();
  return {
    ...model,
    elements: model.elements.map((element) => {
      if (element.id === 'tb-desktop' && element.kind === 'trust-boundary') {
        return { ...element, containedElements: [elementId('el-read')] };
      }
      return element.id === 'fl-bridge-main' && element.kind === 'flow'
        ? { ...element, trustBoundaryIds: [elementId('tb-foreign')] }
        : element;
    }),
  };
};

describe('a neighbourhood kept to one diagram', () => {
  const tree = treeHolding(saerskrivenYamlCodec.write(listedAcross()).output);
  const links = (args: Parameters<typeof getElement>[1]) =>
    answerOf(getElement(tree, args)).links.map((link) =>
      link.relation === 'end'
        ? link.end
        : link.relation === 'flow'
          ? [link.id, ...link.crosses].join(' ')
          : `${link.relation} ${link.id}`,
    );

  it('counts what the file lists on another diagram only where no diagram is named', () => {
    expect(links({ element: 'tb-desktop' })).toContain('holds el-read');
    expect(
      links({ element: 'tb-desktop', diagram: 'agent-and-desktop' }),
    ).not.toContain('holds el-read');
  });

  it('keeps a flow to the boundaries the named diagram draws', () => {
    expect(links({ element: 'el-main' })).toContain(
      'fl-bridge-main tb-foreign tb-desktop',
    );
    expect(
      links({ element: 'el-main', diagram: 'agent-and-desktop' }),
    ).toContain('fl-bridge-main tb-desktop');
  });
});

describe('the facts of a flow as a neighbourhood link', () => {
  const tree = featureCompleteWorkspace();
  const { model } = answerOf(readNamed(tree, undefined));
  const flows = model.elements.flatMap((element) =>
    element.kind === 'flow' ? [element] : [],
  );
  const described = flows.find(
    (flow) =>
      flow.protocol !== undefined &&
      flow.isEncrypted !== undefined &&
      flow.source.kind === 'attached',
  );
  const twoWay = flows.find(
    (flow) => flow.bidirectional && flow.source.kind === 'attached',
  );

  it('carries the protocol and encryption of a flow, and says them in its text', () => {
    if (described?.source.kind !== 'attached') {
      throw new Error('the fixture holds no described flow');
    }
    const neighbourhood = answerOf(
      getElement(tree, { element: described.source.element }),
    );
    expect(neighbourhood.links).toContainEqual(
      expect.objectContaining({
        id: described.id,
        direction: described.bidirectional ? 'both' : 'out',
        protocol: described.protocol,
        isEncrypted: described.isEncrypted,
      }),
    );
    expect(renderElementRecord(neighbourhood).join('\n')).toContain(
      `protocol ${described.protocol ?? ''}, ${described.isEncrypted === true ? 'encrypted' : 'not encrypted'}`,
    );
  });

  it('reads a flow that runs both ways as running both ways', () => {
    if (twoWay?.source.kind !== 'attached') {
      throw new Error('the fixture holds no two-way flow');
    }
    const neighbourhood = answerOf(
      getElement(tree, { element: twoWay.source.element }),
    );
    expect(neighbourhood.links).toContainEqual(
      expect.objectContaining({ id: twoWay.id, direction: 'both' }),
    );
    expect(renderElementRecord(neighbourhood).join('\n')).toContain(
      `both ${quotedForTerminal(twoWay.id)}`,
    );
  });
});

describe('a boundary and a shared name read with their neighbourhood', () => {
  it('lists what lies one flow beyond what a boundary holds at depth 2', () => {
    expect(
      read({ element: 'tb-desktop-s0', depth: 2 }).beyond?.map(({ id }) => id),
    ).toEqual(['el-bridge-s0', 'el-fs-s0']);
  });

  it('refuses a name more than one element carries', () => {
    expect(
      refusalOf(
        getElement(largeModelWorkspace(2), { element: 'Electron main' }),
      ),
    ).toEqual([
      'More than one element is named "Electron main".',
      'Name one by its id, which saer_search_elements gives.',
    ]);
  });
});

describe('the assumptions linking an element', () => {
  it('lists each with its status and prose, and says none where none links it', () => {
    const workspace = treeHolding(
      committedText('saerskriven/feature-complete.yaml'),
    );
    const archive = answerOf(
      getElement(workspace, { element: 'store-archive' }),
    );
    expect(archive.assumptions).toEqual([
      expect.objectContaining({
        id: 'assumption-invalidated',
        status: 'invalidated',
        elements: ['store-archive'],
      }),
    ]);
    expect(renderElementRecord(archive)).toContain(
      '  "assumption-invalidated" (invalidated): Backups never leave the host.',
    );
    expect(
      renderElementRecord(
        answerOf(getElement(workspace, { element: 'actor-patient' })),
      ),
    ).toContain('assumptions: none');
  });

  it('stops within the read budget, saying where saer_search_records reads on', () => {
    const model = ownModel();
    const many: Model = {
      ...model,
      assumptions: Array.from({ length: 400 }, (_, index) => ({
        id: assumptionId(`as-many-${String(index)}`),
        prose: 'A fact read from the source and not yet checked. '.repeat(4),
        status: 'unconfirmed' as const,
        threats: [],
        elements: [elementId('el-model-file')],
        appliesToModel: false,
      })),
    };
    const answer = answerOf(
      getElement(treeHolding(saerskrivenYamlCodec.write(many).output), {
        element: 'el-model-file',
      }),
    );
    const lines = renderElementRecord(answer);
    expect(withinBudget(lines)).toBe(true);
    expect(answer.assumptionCounts.truncated).toBe(true);
    expect(lines.join('\n')).toContain(
      'Call saer_search_records with `element`',
    );
  });
});
