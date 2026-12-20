import { saerskrivenYamlWireSchema } from '@saerskriven/wire-saerskriven-yaml';
import { saerskrivenYamlV2WireSchema } from '@saerskriven/wire-saerskriven-yaml-v2';
import {
  saerskrivenYamlV3WireSchema,
  type SaerskrivenYamlV3Document,
} from '@saerskriven/wire-saerskriven-yaml-v3';
import type { SaerskrivenYamlThreat } from '@saerskriven/wire-saerskriven-yaml';
import { parse } from 'yaml';
import type { canonicalOrder } from './canonical-order.js';
import { currentSaerskrivenYaml } from './saerskriven-yaml-migration.js';
import {
  featureCompleteV3Yaml,
  featureCompleteYaml,
  version1Document,
} from './saerskriven-yaml.fixtures.js';

type Schema = Parameters<typeof canonicalOrder>[0];

function declaredKeys(schema: Schema, prefix = ''): string[] {
  const { shape, element, options } = schema.def;
  if (shape !== undefined) {
    return Object.entries(shape).flatMap(([key, field]) => [
      `${prefix}${key}${field.def.type === 'optional' ? '?' : ''}`,
      ...declaredKeys(field, `${prefix}${key}.`),
    ]);
  }
  if (element !== undefined) {
    return declaredKeys(element, prefix);
  }
  return (options ?? []).flatMap((option) => declaredKeys(option, prefix));
}

const threat = (
  id: string,
  number: number,
  status: SaerskrivenYamlThreat['status'],
  text: string,
): SaerskrivenYamlThreat => ({
  id,
  number,
  title: `Threat ${String(number)}`,
  category: { methodology: 'STRIDE', category: 'spoofing' },
  severity: 'high',
  status,
  description: '',
  mitigation: text,
  elements: [],
});

const version1 = version1Document({
  diagrams: [
    {
      id: 'diagram-1',
      title: 'Main',
      elements: [
        {
          kind: 'actor',
          id: 'element-1',
          name: 'Gateway',
          description: '',
          outOfScope: false,
          reasonOutOfScope: '',
          position: { x: 0, y: 0 },
          size: { width: 10, height: 10 },
        },
      ],
    },
  ],
  threats: [
    threat('threat-1', 1, 'mitigated', 'Sign every request.'),
    threat('threat-2', 2, 'open', 'Rotate the key.'),
    threat('threat-3', 3, 'accepted-risk', ''),
  ],
  lastIssuedThreatNumber: 3,
  mitigations: [
    {
      id: 'mitigation-held',
      title: 'Held',
      prose: '',
      status: 'verified',
      threats: ['threat-3'],
    },
  ],
  assumptions: [
    {
      id: 'assumption-linked',
      prose: 'Callers sit behind the gateway.',
      status: 'invalidated',
      elements: ['element-1'],
      threats: ['threat-1'],
    },
    {
      id: 'assumption-model',
      prose: 'This model is kept by hand.',
      status: 'unconfirmed',
      elements: [],
      threats: [],
    },
    {
      id: 'assumption-element',
      prose: 'The admin port listens on localhost only.',
      status: 'unconfirmed',
      elements: ['element-1'],
      threats: [],
    },
  ],
});

const migrated = currentSaerskrivenYaml(version1);

describe('the version 2 wire schema', () => {
  it('declares the keys of version 1, less the threat text, with the model link of an assumption and, optionally, its element links, the model link of a threat, the accent of an element, the links of every record and the tags of an element and a threat', () => {
    const version1Keys = declaredKeys(saerskrivenYamlWireSchema).filter(
      (key) => key !== 'threats.mitigation' && key !== 'assumptions.elements',
    );
    expect(new Set(declaredKeys(saerskrivenYamlV2WireSchema))).toEqual(
      new Set([
        ...version1Keys,
        'assumptions.elements?',
        'assumptions.appliesToModel',
        'threats.appliesToModel?',
        'diagrams.elements.accent?',
        'diagrams.elements.links?',
        'threats.links?',
        'mitigations.links?',
        'assumptions.links?',
        'diagrams.elements.tags?',
        'threats.tags?',
      ]),
    );
  });
});

describe('currentSaerskrivenYaml', () => {
  it('gives a document the version 3 schema holds as it is', () => {
    expect(saerskrivenYamlV3WireSchema.parse(migrated.document)).toEqual(
      migrated.document,
    );
  });

  it('places each version 2 element on the diagram that drew it, keeping every id, order and value, its accent on its placement, and reports nothing', () => {
    expect(
      currentSaerskrivenYaml(
        saerskrivenYamlV2WireSchema.parse(parse(featureCompleteYaml)),
      ),
    ).toEqual({
      document: saerskrivenYamlV3WireSchema.parse(parse(featureCompleteV3Yaml)),
      divergences: [],
    });
  });

  it('carries an accent no release knows onto the placement as the file states it', () => {
    const document = saerskrivenYamlV2WireSchema.parse(
      parse(featureCompleteYaml.replace('accent: s1', 'accent: s9')),
    );
    expect(
      currentSaerskrivenYaml(document).document.diagrams[0].placements,
    ).toContainEqual(
      expect.objectContaining({ element: 'process-booking', accent: 's9' }),
    );
  });

  it('makes one record of each non-empty text, implemented on a mitigated threat and proposed on any other', () => {
    expect(migrated.document.mitigations).toEqual([
      version1.mitigations[0],
      expect.objectContaining({
        prose: 'Sign every request.',
        status: 'implemented',
        threats: ['threat-1'],
      }),
      expect.objectContaining({
        prose: 'Rotate the key.',
        status: 'proposed',
        threats: ['threat-2'],
      }),
    ]);
  });

  it('applies to the model only the assumption that links neither a threat nor an element, keeping every status and link', () => {
    expect(migrated.document.assumptions).toEqual([
      {
        id: 'assumption-linked',
        prose: 'Callers sit behind the gateway.',
        status: 'invalidated',
        threats: ['threat-1'],
        elements: ['element-1'],
        appliesToModel: false,
      },
      {
        id: 'assumption-model',
        prose: 'This model is kept by hand.',
        status: 'unconfirmed',
        threats: [],
        appliesToModel: true,
      },
      {
        id: 'assumption-element',
        prose: 'The admin port listens on localhost only.',
        status: 'unconfirmed',
        threats: [],
        elements: ['element-1'],
        appliesToModel: false,
      },
    ]);
  });

  it('reports nothing where every element link names an element', () => {
    expect(migrated.divergences).toEqual([]);
  });

  it('drops an element link naming no element and reports the assumption narrowed, applying it to the model where it links nothing else', () => {
    const unknownLinks = currentSaerskrivenYaml({
      ...version1,
      assumptions: version1.assumptions.map((assumption) => ({
        ...assumption,
        elements: [...assumption.elements, 'element-9', 'element-9'],
      })),
      diagrams: [],
    });
    expect(
      unknownLinks.document.assumptions.map(({ elements, appliesToModel }) => ({
        elements,
        appliesToModel,
      })),
    ).toEqual([
      { elements: undefined, appliesToModel: false },
      { elements: undefined, appliesToModel: true },
      { elements: undefined, appliesToModel: true },
    ]);
    expect(unknownLinks.divergences).toEqual(
      ['assumption-linked', 'assumption-model', 'assumption-element'].map(
        (id) => ({
          subject: { kind: 'assumption', id },
          detail: {
            code: 'assumption-element-links-unknown',
            parameters: {
              elements:
                id === 'assumption-model'
                  ? ['element-9']
                  : ['element-1', 'element-9'],
            },
          },
          reason: 'narrowed',
        }),
      ),
    );
  });

  it('hands back a version 3 document as it is, reporting nothing', () => {
    const document: SaerskrivenYamlV3Document = migrated.document;
    expect(currentSaerskrivenYaml(document)).toEqual({
      document,
      divergences: [],
    });
  });
});
