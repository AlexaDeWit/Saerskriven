import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { codesOf, type ModelInput } from '@saerskriven/model';
import { parsedFixture, repositoryRoot } from '@saerskriven/model/fixtures';
import { describe, expect, it } from 'vitest';
import {
  featureText,
  featuresLostBy,
  featuresNotKept,
  keepingSchema,
  keepsAsDesigned,
  modelFeatureSchema,
  type FormatCapabilities,
  type Keeping,
  type ModelFeature,
} from './capabilities.js';
import {
  capabilitiesOf,
  featuresLostByEdit,
  formatNameSchema,
} from './detect.js';
import {
  divergenceDetailSchema,
  type DivergenceCode,
} from './divergence-detail.js';
import { importCapabilities } from './import-capabilities.js';
import { saerskrivenYamlCodec } from './saerskriven-yaml.js';
import { threatDragonCodec } from './threat-dragon.js';

const formatsTable = readFileSync(
  join(repositoryRoot, 'docs/formats.md'),
  'utf8',
);

const declarations: Record<string, FormatCapabilities> = {
  'Saerskriven YAML': capabilitiesOf('saerskriven-yaml'),
  'Threat Dragon': capabilitiesOf('threat-dragon'),
  OTM: importCapabilities.otm,
  'TM-BOM': importCapabilities.tmbom,
};

const rowFeatures: Record<string, ModelFeature> = {
  'Elements and flows': 'elements-and-flows',
  'Security facts': 'security-facts',
  'Note names, scope of notes and boundaries': 'note-names-and-scope',
  Diagrams: 'diagrams',
  Positions: 'positions',
  Waypoints: 'waypoints',
  'Sizes under 10': 'small-sizes',
  'Pinned sides of flow ends': 'pinned-sides',
  'Elements on several diagrams': 'shared-elements',
  'Flow ends drawn away': 'away-ends',
  "Relationships to other diagrams' elements": 'cross-diagram-relationships',
  Accents: 'accents',
  Threats: 'threats',
  'Threats on trust boundaries or notes': 'threats-on-boundaries-and-notes',
  'Threats on the whole model or on nothing': 'model-wide-threats',
  'Mitigation records': 'mitigation-records',
  Assumptions: 'assumptions',
  Links: 'links',
  Tags: 'tags',
  'Model metadata': 'model-metadata',
  'Keys this release does not declare': 'undeclared-keys',
  "The format's fields the model lacks": 'foreign-fields',
};

const cellKeeping: Record<string, Keeping> = {
  Kept: 'kept',
  'Approx.': 'approximate',
  Dropped: 'dropped',
  'n/a': 'absent',
};

type Table = {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
};

function tableRows(text: string): Table {
  const lines = text
    .split('\n')
    .filter((line) => line.startsWith('| '))
    .map((line) =>
      line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim()),
    );
  const [header = [], , ...rows] = lines;
  return { columns: header.slice(1), rows };
}

function keepingOf(cell: string): Keeping | undefined {
  const match = /^(Kept|Approx\.|Dropped|n\/a)(?: \(\d+\))?$/u.exec(cell);
  return match?.[1] === undefined ? undefined : cellKeeping[match[1]];
}

const element = {
  description: '',
  outOfScope: false,
  reasonOutOfScope: '',
};

const box = (x: number, y: number, width = 120, height = 60) => ({
  position: { x, y },
  size: { width, height },
});

const attached = (id: string) => ({ kind: 'attached', element: id }) as const;

/**
 * A model a Threat Dragon write keeps as designed: an actor, a process and a
 * store on diagram 1, a flow joining two of them, a threat on the process and
 * one untitled proposed record on that open threat.
 */
const kept: ModelInput = {
  metadata: { title: 'Kept', owner: '', description: '', contributors: [] },
  elements: [
    { kind: 'actor', id: 'customer', name: 'Customer', ...element },
    { kind: 'process', id: 'web-app', name: 'Web app', ...element },
    { kind: 'store', id: 'orders', name: 'Orders', ...element },
    {
      kind: 'flow',
      id: 'query',
      name: 'Query',
      ...element,
      source: attached('web-app'),
      target: attached('orders'),
      bidirectional: false,
    },
  ],
  diagrams: [
    {
      id: '1',
      title: 'Overview',
      placements: [
        { element: 'customer', ...box(40, 40) },
        { element: 'web-app', ...box(240, 40) },
        { element: 'orders', ...box(440, 40) },
        {
          element: 'query',
          waypoints: [],
          source: {},
          target: {},
        },
      ],
    },
  ],
  threats: [
    {
      id: 'tampering',
      number: 1,
      title: 'Orders altered',
      category: { methodology: 'STRIDE', category: 'tampering' },
      severity: 'high',
      status: 'open',
      description: '',
      elements: ['web-app'],
      appliesToModel: false,
    },
  ],
  mitigations: [
    {
      id: 'tampering-mitigation',
      title: '',
      prose: 'Sign each order.',
      status: 'proposed',
      threats: ['tampering'],
    },
  ],
  assumptions: [],
  lastIssuedThreatNumber: 2,
};

const [baseThreat] = kept.threats;

const [baseMitigation] = kept.mitigations;

type ElementInput = ModelInput['elements'][number];

type PlacementInput = ModelInput['diagrams'][number]['placements'][number];

const boundaryWith = (
  change: {
    readonly containedElements?: string[];
    readonly outOfScope?: boolean;
    readonly reasonOutOfScope?: string;
  } = {},
): ElementInput => ({
  kind: 'trust-boundary',
  id: 'zone',
  name: 'Zone',
  ...element,
  containedElements: [],
  crossingFlows: [],
  ...change,
});

const boundary = boundaryWith();

const boundaryPlacement: PlacementInput = {
  element: 'zone',
  shape: { kind: 'box', ...box(200, 0, 400, 200) },
};

const withElement = (
  added: ElementInput,
  placement: PlacementInput,
  model: ModelInput = kept,
): ModelInput => ({
  ...model,
  elements: [...model.elements, added],
  diagrams: model.diagrams.map((diagram, index) =>
    index === 0
      ? { ...diagram, placements: [...diagram.placements, placement] }
      : diagram,
  ),
});

const withPlacements = (
  placements: ModelInput['diagrams'][number]['placements'],
): ModelInput => {
  const [diagram] = kept.diagrams;
  return diagram === undefined
    ? kept
    : { ...kept, diagrams: [{ ...diagram, placements }] };
};

const secondDiagram = (
  model: ModelInput,
  placements: ModelInput['diagrams'][number]['placements'],
): ModelInput => ({
  ...model,
  diagrams: [...model.diagrams, { id: '2', title: 'Detail', placements }],
});

const withThreat = (
  change: Partial<ModelInput['threats'][number]>,
  model: ModelInput = kept,
): ModelInput =>
  baseThreat === undefined
    ? model
    : { ...model, threats: [{ ...baseThreat, ...change }] };

const withMitigations = (
  mitigations: ModelInput['mitigations'],
  model: ModelInput = kept,
): ModelInput => ({ ...model, mitigations });

const mitigation = (
  change: Partial<ModelInput['mitigations'][number]>,
): ModelInput['mitigations'][number] =>
  baseMitigation === undefined
    ? {
        id: 'unused',
        title: '',
        prose: '',
        status: 'proposed',
        threats: [],
      }
    : { ...baseMitigation, ...change };

/**
 * For each code Threat Dragon's declaration names, a model whose write
 * reports it, and the feature it is reported for.
 */
const threatDragonUses: readonly {
  readonly feature: ModelFeature;
  readonly code: DivergenceCode;
  readonly model: ModelInput;
}[] = [
  {
    feature: 'note-names-and-scope',
    code: 'note-name-dropped',
    model: withElement(
      { kind: 'text', id: 'legend', name: 'Legend', ...element, text: 'Key' },
      { element: 'legend', ...box(40, 200) },
    ),
  },
  {
    feature: 'note-names-and-scope',
    code: 'scope-marking-dropped',
    model: withElement(
      boundaryWith({ outOfScope: true, reasonOutOfScope: 'Hosted' }),
      boundaryPlacement,
    ),
  },
  {
    feature: 'diagrams',
    code: 'diagram-name-numbered',
    model: {
      ...kept,
      diagrams: kept.diagrams.map((diagram) => ({
        ...diagram,
        id: 'overview',
      })),
    },
  },
  {
    feature: 'small-sizes',
    code: 'size-raised',
    model: withPlacements(
      kept.diagrams[0]?.placements.map((placement) =>
        placement.element === 'customer'
          ? { element: 'customer', ...box(40, 40, 8, 8) }
          : placement,
      ) ?? [],
    ),
  },
  {
    feature: 'shared-elements',
    code: 'element-split-across-diagrams',
    model: secondDiagram(kept, [{ element: 'customer', ...box(40, 40) }]),
  },
  {
    feature: 'away-ends',
    code: 'flow-end-drawn-away-freed',
    model: {
      ...kept,
      diagrams: [
        {
          id: '1',
          title: 'Overview',
          placements: [
            { element: 'customer', ...box(40, 40) },
            { element: 'web-app', ...box(240, 40) },
            {
              element: 'query',
              waypoints: [],
              source: {},
              target: { position: { x: 520, y: 70 } },
            },
          ],
        },
        {
          id: '2',
          title: 'Detail',
          placements: [{ element: 'orders', ...box(40, 40) }],
        },
      ],
    },
  },
  {
    feature: 'cross-diagram-relationships',
    code: 'relationships-off-diagram-dropped',
    model: {
      ...kept,
      elements: [
        ...kept.elements,
        { kind: 'store', id: 'archive', name: 'Archive', ...element },
        boundaryWith({ containedElements: ['archive'] }),
      ],
      diagrams: [
        {
          id: '1',
          title: 'Overview',
          placements: [
            ...kept.diagrams.flatMap((diagram) => diagram.placements),
            boundaryPlacement,
          ],
        },
        {
          id: '2',
          title: 'Detail',
          placements: [{ element: 'archive', ...box(40, 40) }],
        },
      ],
    },
  },
  {
    feature: 'accents',
    code: 'accents-dropped',
    model: withPlacements(
      kept.diagrams[0]?.placements.map((placement) =>
        placement.element === 'customer'
          ? { element: 'customer', ...box(40, 40), accent: 's1' }
          : placement,
      ) ?? [],
    ),
  },
  {
    feature: 'threats',
    code: 'threat-category-unnamed',
    model: withThreat({
      category: {
        methodology: 'PLOT4ai',
        category: 'accountability-and-human-oversight',
      },
    }),
  },
  {
    feature: 'threats-on-boundaries-and-notes',
    code: 'threat-attachment-stray',
    model: withThreat(
      { elements: ['web-app', 'zone'] },
      withElement(boundary, boundaryPlacement),
    ),
  },
  {
    feature: 'model-wide-threats',
    code: 'threat-model-link-dropped',
    model: withThreat({ appliesToModel: true }),
  },
  {
    feature: 'model-wide-threats',
    code: 'threat-unplaceable',
    model: withThreat({ elements: [] }, withMitigations([])),
  },
  {
    feature: 'mitigation-records',
    code: 'mitigation-records-merged',
    model: withMitigations([
      mitigation({}),
      mitigation({ id: 'second', prose: 'Check totals.' }),
    ]),
  },
  {
    feature: 'mitigation-records',
    code: 'mitigation-title-merged',
    model: withMitigations([mitigation({ title: 'Signatures' })]),
  },
  {
    feature: 'mitigation-records',
    code: 'mitigation-empty-dropped',
    model: withMitigations([mitigation({ prose: '' })]),
  },
  {
    feature: 'mitigation-records',
    code: 'mitigation-status-dropped',
    model: withMitigations([mitigation({ status: 'implemented' })]),
  },
  {
    feature: 'mitigation-records',
    code: 'mitigation-unlinked',
    model: withMitigations([mitigation({ threats: [] })]),
  },
  {
    feature: 'mitigation-records',
    code: 'mitigation-split-across-threats',
    model: withMitigations(
      [mitigation({ threats: ['tampering', 'spoofing'] })],
      {
        ...kept,
        threats: [
          ...kept.threats,
          {
            id: 'spoofing',
            number: 2,
            title: 'Customer impersonated',
            category: { methodology: 'STRIDE', category: 'spoofing' },
            severity: 'medium',
            status: 'open',
            description: '',
            elements: ['customer'],
            appliesToModel: false,
          },
        ],
      },
    ),
  },
  {
    feature: 'assumptions',
    code: 'assumption-unrecorded',
    model: {
      ...kept,
      assumptions: [
        {
          id: 'hosted',
          prose: 'The host patches the database.',
          status: 'unconfirmed',
          threats: [],
          elements: [],
          appliesToModel: true,
        },
      ],
    },
  },
  {
    feature: 'links',
    code: 'links-dropped',
    model: withThreat({
      links: [{ label: 'Ticket', url: 'https://example.com/1' }],
    }),
  },
  {
    feature: 'tags',
    code: 'tags-dropped',
    model: withThreat({ tags: ['release-2'] }),
  },
];

const threatDragonWriteModules = [
  'threat-dragon-write.ts',
  'threat-dragon-cells.ts',
  'threat-dragon-diagrams.ts',
  'threat-dragon-placements.ts',
  'threat-dragon-threats.ts',
  'threat-dragon-mitigations.ts',
];

const threatDragonWriteBack: readonly DivergenceCode[] = [
  'release-restamped',
  'threat-mark-raised-by-issue',
  'threat-mark-raised-to-issued',
  'diagram-mark-raised-by-issue',
  'diagram-mark-raised-to-issued',
  'diagram-discarded',
  'cell-discarded',
  'cell-reshaped',
  'threat-discarded',
  'threat-copy-detached',
  'threat-split-across-elements',
];

function codesNamedIn(modules: readonly string[]): ReadonlySet<string> {
  const codes = new Set<string>(codesOf(divergenceDetailSchema));
  return new Set(
    modules.flatMap((module) =>
      [
        ...readFileSync(
          join(repositoryRoot, 'packages/formats/src/lib', module),
          'utf8',
        ).matchAll(/'([a-z0-9-]+)'/gu),
      ].flatMap(([, literal = '']) => (codes.has(literal) ? [literal] : [])),
    ),
  );
}

function threatDragonWrite(input: ModelInput) {
  return threatDragonCodec.write(parsedFixture(input)).divergences;
}

describe('what each format declares it keeps', () => {
  it('agrees with every row and column of docs/formats.md', () => {
    const table = tableRows(formatsTable);
    expect(table.columns).toEqual(Object.keys(declarations));
    expect(table.rows.map(([label]) => label)).toEqual(
      Object.keys(rowFeatures),
    );
    expect(Object.values(rowFeatures)).toEqual(modelFeatureSchema.options);
    const documented = table.rows.flatMap(([label = '', ...cells]) =>
      cells.map((cell, index) => ({
        column: table.columns[index],
        feature: rowFeatures[label],
        keeps: keepingOf(cell),
      })),
    );
    const declared = documented.map(({ column, feature }) => ({
      column,
      feature,
      keeps:
        column === undefined || feature === undefined
          ? undefined
          : declarations[column]?.[feature].keeps,
    }));
    expect(documented).toEqual(declared);
    expect(documented.every(({ keeps }) => keeps !== undefined)).toBe(true);
  });

  it('declares one keeping for each feature in every format', () => {
    for (const capabilities of Object.values(declarations)) {
      expect(Object.keys(capabilities)).toEqual(modelFeatureSchema.options);
      for (const feature of modelFeatureSchema.options) {
        expect(keepingSchema.options).toContain(capabilities[feature].keeps);
      }
    }
  });

  it('is carried by each codec that writes, under its format', () => {
    expect(capabilitiesOf('threat-dragon')).toBe(
      threatDragonCodec.capabilities,
    );
    expect(capabilitiesOf('saerskriven-yaml')).toBe(
      saerskrivenYamlCodec.capabilities,
    );
    expect(formatNameSchema.options).toHaveLength(2);
  });

  it('leaves nothing off in Saerskriven YAML or in a format only read', () => {
    expect(featuresNotKept(capabilitiesOf('saerskriven-yaml'))).toEqual([]);
    expect(featuresNotKept(importCapabilities.otm)).toEqual([]);
    expect(featuresNotKept(importCapabilities.tmbom)).toEqual([]);
  });

  it('names what Threat Dragon does not keep as designed, and keeps rounding', () => {
    const capabilities = capabilitiesOf('threat-dragon');
    expect(featuresNotKept(capabilities)).toEqual([
      'note-names-and-scope',
      'diagrams',
      'small-sizes',
      'shared-elements',
      'away-ends',
      'cross-diagram-relationships',
      'accents',
      'threats',
      'threats-on-boundaries-and-notes',
      'model-wide-threats',
      'mitigation-records',
      'assumptions',
      'links',
      'tags',
    ]);
    expect(keepsAsDesigned(capabilities, 'positions')).toBe(true);
    expect(keepsAsDesigned(capabilities, 'undeclared-keys')).toBe(true);
  });
});

describe('what the tools call a feature a format does not keep', () => {
  it('names each cause a mitigation record is not kept for', () => {
    const text = featureText('mitigation-records');
    expect(text).toContain("a mitigation's title");
    expect(text).toContain("a status its threat's status does not give");
    expect(text).toContain('an empty mitigation');
    expect(text).toContain('a mitigation on no threat or on more than one');
    expect(text).toContain('more than one mitigation on a threat');
  });
});

describe("Threat Dragon's declaration against its write", () => {
  const capabilities = capabilitiesOf('threat-dragon');

  it('reports no feature lost for a model it keeps as designed', () => {
    expect(featuresLostBy(capabilities, threatDragonWrite(kept))).toEqual([]);
  });

  it('has a model for each code it declares, and no more', () => {
    const declared = featuresNotKept(capabilities).flatMap((feature) =>
      capabilities[feature].reports.map((code) => `${feature} ${code}`),
    );
    const used = threatDragonUses.map(
      ({ feature, code }) => `${feature} ${code}`,
    );
    expect(new Set(used)).toEqual(new Set(declared));
  });

  it('declares or allows as a write back every code its write can report, and nothing it cannot', () => {
    const declared = featuresNotKept(capabilities).flatMap(
      (feature) => capabilities[feature].reports,
    );
    expect(
      declared.filter((code) => threatDragonWriteBack.includes(code)),
    ).toEqual([]);
    expect(codesNamedIn(threatDragonWriteModules)).toEqual(
      new Set([...declared, ...threatDragonWriteBack]),
    );
  });

  it.each(threatDragonUses)(
    'reports $code for a model using $feature',
    ({ feature, code, model }) => {
      const divergences = threatDragonWrite(model);
      expect(divergences.map(({ detail }) => detail.code)).toContain(code);
      expect(featuresLostBy(capabilities, divergences)).toEqual([feature]);
    },
  );

  it('names both features a threat on a boundary alone loses', () => {
    const divergences = threatDragonWrite(
      withThreat(
        { elements: ['zone'] },
        withMitigations([], withElement(boundary, boundaryPlacement)),
      ),
    );
    expect(featuresLostBy(capabilities, divergences)).toEqual([
      'threats-on-boundaries-and-notes',
      'model-wide-threats',
    ]);
  });
});

/** The base model with `ids` drawn under 10 on its one diagram. */
const shrunk = (ids: readonly string[]) =>
  parsedFixture(
    withPlacements(
      kept.diagrams[0]?.placements.map((placement) =>
        ids.includes(placement.element)
          ? { element: placement.element, ...box(40, 40, 8, 8) }
          : placement,
      ) ?? [],
    ),
  );

/**
 * The base model with the customer drawn under 10, which a Threat Dragon
 * write raises, and out of scope where `outOfScope`.
 */
const smallCustomer = (outOfScope: boolean): ModelInput => {
  const drawn = withPlacements(
    kept.diagrams[0]?.placements.map((placement) =>
      placement.element === 'customer'
        ? { element: 'customer', ...box(40, 40, 8, 8) }
        : placement,
    ) ?? [],
  );
  return {
    ...drawn,
    elements: drawn.elements.map((record) =>
      record.id === 'customer' ? { ...record, outOfScope } : record,
    ),
  };
};

/** `model` with the customer on a third diagram. */
const third = (model: ModelInput): ModelInput => ({
  ...model,
  diagrams: [
    ...model.diagrams,
    {
      id: '3',
      title: 'Edge',
      placements: [{ element: 'customer', ...box(40, 40) }],
    },
  ],
});

describe('what an edit makes a format lose', () => {
  const tagged = parsedFixture(withThreat({ tags: ['release-2'] }));

  it('names a feature the edit adds and the format does not keep', () => {
    expect(
      featuresLostByEdit(
        { format: 'threat-dragon' },
        parsedFixture(kept),
        tagged,
      ),
    ).toEqual(['tags']);
  });

  it('leaves out what the model held before the edit', () => {
    expect(
      featuresLostByEdit({ format: 'threat-dragon' }, tagged, tagged),
    ).toEqual([]);
  });

  it('names a feature the file already loses where the edit loses it again elsewhere', () => {
    const twice = parsedFixture({
      ...withThreat({ tags: ['release-2'] }),
      threats: [
        ...(withThreat({ tags: ['release-2'] }).threats ?? []),
        ...(baseThreat === undefined
          ? []
          : [{ ...baseThreat, id: 'spoofing', number: 2, tags: ['audit'] }]),
      ],
    });
    expect(
      featuresLostByEdit({ format: 'threat-dragon' }, tagged, twice),
    ).toEqual(['tags']);
  });

  it('names a feature the edit loses more of on the same record, and not less', () => {
    const more = parsedFixture(withThreat({ tags: ['release-2', 'audit'] }));
    expect(
      featuresLostByEdit({ format: 'threat-dragon' }, tagged, more),
    ).toEqual(['tags']);
    expect(
      featuresLostByEdit({ format: 'threat-dragon' }, more, tagged),
    ).toEqual([]);
  });

  it('names a size under 10 on a second element while one is already raised', () => {
    expect(
      featuresLostByEdit(
        { format: 'threat-dragon' },
        shrunk(['customer']),
        shrunk(['customer', 'orders']),
      ),
    ).toEqual(['small-sizes']);
    expect(
      featuresLostByEdit(
        { format: 'threat-dragon' },
        shrunk(['customer']),
        shrunk(['customer']),
      ),
    ).toEqual([]);
  });

  it('names an element shared onto a further diagram', () => {
    const shared = secondDiagram(kept, [
      { element: 'customer', ...box(40, 40) },
    ]);
    expect(
      featuresLostByEdit(
        { format: 'threat-dragon' },
        parsedFixture(shared),
        parsedFixture(third(shared)),
      ),
    ).toEqual(['shared-elements']);
  });

  it('names nothing new where the edit renames a diagram an element is shared onto', () => {
    const shared = secondDiagram(kept, [
      { element: 'customer', ...box(40, 40) },
    ]);
    expect(
      featuresLostByEdit(
        { format: 'threat-dragon' },
        parsedFixture(shared),
        parsedFixture({
          ...shared,
          diagrams: shared.diagrams.map((diagram) => ({
            ...diagram,
            title: `${diagram.title}, renamed`,
          })),
        }),
      ),
    ).toEqual([]);
  });

  it('counts a mitigation status only where the edit changed it', () => {
    const mitigated = parsedFixture(withThreat({ status: 'mitigated' }));
    expect(
      featuresLostByEdit(
        { format: 'threat-dragon' },
        parsedFixture(kept),
        mitigated,
      ),
    ).toEqual([]);
    expect(
      featuresLostByEdit(
        { format: 'threat-dragon' },
        parsedFixture(kept),
        parsedFixture(withMitigations([mitigation({ status: 'implemented' })])),
      ),
    ).toEqual(['mitigation-records']);
  });

  describe('where the edit only takes from a record the file already loses something of', () => {
    const onBoundary = withElement(boundary, boundaryPlacement);
    const spread = parsedFixture(
      withThreat({ elements: ['web-app', 'zone'] }, onBoundary),
    );

    it('names nothing where a detach leaves a threat on a trust boundary alone, nor for the mitigation that goes with it', () => {
      expect(
        featuresLostByEdit(
          { format: 'threat-dragon' },
          spread,
          parsedFixture(withThreat({ elements: ['zone'] }, onBoundary)),
        ),
      ).toEqual([]);
    });

    it('names what an attach puts a threat on a trust boundary alone, its mitigation included', () => {
      expect(
        featuresLostByEdit(
          { format: 'threat-dragon' },
          parsedFixture(withThreat({}, onBoundary)),
          parsedFixture(withThreat({ elements: ['zone'] }, onBoundary)),
        ),
      ).toEqual([
        'threats-on-boundaries-and-notes',
        'model-wide-threats',
        'mitigation-records',
      ]);
    });

    it('names what the edit loses where it also changes that record otherwise', () => {
      expect(
        featuresLostByEdit(
          { format: 'threat-dragon' },
          spread,
          parsedFixture(
            withThreat(
              {
                elements: ['zone'],
                category: {
                  methodology: 'PLOT4ai',
                  category: 'accountability-and-human-oversight',
                },
              },
              onBoundary,
            ),
          ),
        ),
      ).toEqual(['model-wide-threats', 'mitigation-records']);
    });

    it('names what the edit adds elsewhere about that record, though the record itself was only taken from', () => {
      const small = smallCustomer(true);
      expect(
        featuresLostByEdit(
          { format: 'threat-dragon' },
          parsedFixture(small),
          parsedFixture(
            secondDiagram(smallCustomer(false), [
              { element: 'customer', ...box(40, 40) },
            ]),
          ),
        ),
      ).toEqual(['shared-elements']);
      expect(
        featuresLostByEdit(
          { format: 'threat-dragon' },
          parsedFixture(small),
          parsedFixture(smallCustomer(false)),
        ),
      ).toEqual([]);
    });
  });

  it('names nothing in a format that keeps everything', () => {
    expect(
      featuresLostByEdit(
        { format: 'saerskriven-yaml' },
        parsedFixture(kept),
        tagged,
      ),
    ).toEqual([]);
  });
});
