import {
  saerskrivenYamlV2WireSchema,
  type SaerskrivenYamlV2AssumptionStatus,
  type SaerskrivenYamlV2Document,
} from './saerskriven-yaml-v2-wire.js';

const document: SaerskrivenYamlV2Document = {
  formatVersion: 2,
  metadata: {
    title: 'One threat',
    owner: '',
    description: '',
    contributors: [],
  },
  diagrams: [
    {
      id: 'diagram-1',
      title: 'Only',
      elements: [
        {
          kind: 'process',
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
    {
      id: 'threat-1',
      number: 1,
      title: 'Spoofed caller',
      category: { methodology: 'STRIDE', category: 'spoofing' },
      severity: 'high',
      status: 'open',
      description: '',
      elements: ['element-1'],
    },
  ],
  lastIssuedThreatNumber: 1,
  mitigations: [
    {
      id: 'mitigation-1',
      title: 'Mutual TLS',
      prose: '',
      status: 'proposed',
      threats: ['threat-1'],
    },
  ],
  assumptions: [
    {
      id: 'assumption-1',
      prose: 'Callers sit behind the gateway.',
      status: 'unconfirmed',
      threats: ['threat-1'],
      appliesToModel: false,
    },
  ],
};

function parsedOf(value: unknown) {
  const result = saerskrivenYamlV2WireSchema.safeParse(value);
  return result.success ? result.data : undefined;
}

function issuePathsOf(value: unknown) {
  const result = saerskrivenYamlV2WireSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path);
}

describe('the Saerskriven YAML version 2 wire schema', () => {
  it('reads a file of the release it declares', () => {
    expect(parsedOf(document)).toEqual(document);
  });

  it('refuses a version 1 file, at that path', () => {
    expect(issuePathsOf({ ...document, formatVersion: 1 })).toEqual([
      ['formatVersion'],
    ]);
  });

  it('refuses an assumption that omits its model link, at that path', () => {
    const { appliesToModel: _omitted, ...unstated } = document.assumptions[0];
    expect(issuePathsOf({ ...document, assumptions: [unstated] })).toEqual([
      ['assumptions', 0, 'appliesToModel'],
    ]);
  });

  it('reads a threat that states its model link, a key the release before left out', () => {
    const threats = [{ ...document.threats[0], appliesToModel: true }];
    expect(parsedOf({ ...document, threats })).toEqual({
      ...document,
      threats,
    });
  });

  it('reads an accent as text, a key no release knows included, on a canvas note as on any other kind', () => {
    const [process] = document.diagrams[0].elements;
    const note = { ...process, kind: 'text', text: '', accent: 's1' };
    const accented = (elements: readonly object[]) => ({
      ...document,
      diagrams: [{ ...document.diagrams[0], elements }],
    });
    expect(
      parsedOf(accented([{ ...process, accent: 'a key of a later release' }])),
    ).toEqual(accented([{ ...process, accent: 'a key of a later release' }]));
    expect(parsedOf(accented([note]))).toEqual(accented([note]));
  });

  it('drops the threat mitigation text', () => {
    expect(
      parsedOf({
        ...document,
        threats: [{ ...document.threats[0], mitigation: 'Mutual TLS' }],
      }),
    ).toEqual(document);
  });

  it('reads the element links of an assumption, and leaves the key out where the file does', () => {
    const linked = {
      ...document,
      assumptions: [{ ...document.assumptions[0], elements: ['element-1'] }],
    };
    expect(parsedOf(linked)).toEqual(linked);
    expect(parsedOf(document)?.assumptions[0]).not.toHaveProperty('elements');
  });

  it.each<SaerskrivenYamlV2AssumptionStatus>([
    'unconfirmed',
    'valid',
    'invalidated',
  ])('reads an assumption that is %s', (status) => {
    const assumptions = [{ ...document.assumptions[0], status }];
    expect(parsedOf({ ...document, assumptions })).toEqual({
      ...document,
      assumptions,
    });
  });
  it('reads links on an element, a threat and an assumption as text, which the codec checks', () => {
    const [process] = document.diagrams[0].elements;
    const link = { label: 'Source', url: 'ftp://later.test' };
    const linked = {
      ...document,
      diagrams: [
        { ...document.diagrams[0], elements: [{ ...process, links: [link] }] },
      ],
      threats: [{ ...document.threats[0], links: [link] }],
      assumptions: [{ ...document.assumptions[0], links: [link] }],
    };
    expect(parsedOf(linked)).toEqual(linked);
  });
  it('reads tags on an element and a threat as text, which the codec checks', () => {
    const [process] = document.diagrams[0].elements;
    const tagged = {
      ...document,
      diagrams: [
        {
          ...document.diagrams[0],
          elements: [{ ...process, tags: [' v2 ', 'v2'] }],
        },
      ],
      threats: [{ ...document.threats[0], tags: ['team'] }],
    };
    expect(parsedOf(tagged)).toEqual(tagged);
  });
});
