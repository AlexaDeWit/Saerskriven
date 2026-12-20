import { drawnAt } from '@saerskriven/model/fixtures';
import { saerskrivenYamlWireSchema } from '@saerskriven/wire-saerskriven-yaml';
import { saerskrivenYamlV2WireSchema } from '@saerskriven/wire-saerskriven-yaml-v2';
import { Result } from 'effect';
import { parse } from 'yaml';
import { ReadFailure } from './codec.js';
import { readFailureIssues } from './codec.fixtures.js';
import {
  saerskrivenYamlText,
  saerskrivenYamlV3Document,
  writeSaerskrivenYaml,
} from './saerskriven-yaml-write.js';
import {
  readSaerskrivenYaml,
  readSaerskrivenYamlDocument,
} from './saerskriven-yaml-read.js';
import {
  minimalYamlV1,
  oneThreatYamlV1,
  readOrThrow,
} from './saerskriven-yaml.fixtures.js';

const oneFlowDocument = oneThreatYamlV1.replace(
  'threats:',
  [
    '      - kind: store',
    '        id: element-2',
    '        name: Ledger',
    '        description: ""',
    '        outOfScope: false',
    '        reasonOutOfScope: ""',
    '        position:',
    '          x: 200',
    '          y: 0',
    '        size:',
    '          width: 10',
    '          height: 10',
    '      - kind: flow',
    '        id: element-3',
    '        name: Posts',
    '        description: ""',
    '        outOfScope: false',
    '        reasonOutOfScope: ""',
    '        source:',
    '          kind: attached',
    '          element: element-1',
    '        target:',
    '          kind: attached',
    '          element: element-2',
    '        waypoints: []',
    'threats:',
  ].join('\n'),
);

const withPinnedBidirectionalFlow = oneFlowDocument
  .replace(
    '          element: element-2',
    '          element: element-2\n          side: bottom',
  )
  .replace(
    '        waypoints: []',
    '        waypoints: []\n        bidirectional: true',
  );

const elementLinkedAssumption = (elements: readonly string[]) =>
  oneFlowDocument.replace(
    'assumptions: []',
    [
      'assumptions:',
      '  - id: assumption-1',
      '    prose: The ledger is append only.',
      '    status: valid',
      `    elements: [${elements.join(', ')}]`,
      '    threats:',
      '      - threat-1',
    ].join('\n'),
  );

const threatlessAssumption = elementLinkedAssumption([]).replace(
  '    threats:\n      - threat-1',
  '    threats: []',
);

const threatlessAssumptionInVersion2 = threatlessAssumption
  .replace('formatVersion: 1', 'formatVersion: 2')
  .replace('    mitigation: ""\n', '')
  .replace('    elements: []\n    threats: []', '    threats: []');

const withMitigationText = (status: string) =>
  oneThreatYamlV1
    .replace('    status: open', `    status: ${status}`)
    .replace('    mitigation: ""', '    mitigation: Sign every request.');

const withMitigationRecord = (id: string) =>
  withMitigationText('open').replace(
    'mitigations: []',
    [
      'mitigations:',
      `  - id: ${id}`,
      '    title: Mutual TLS',
      '    prose: ""',
      '    status: verified',
      '    threats:',
      '      - threat-1',
    ].join('\n'),
  );

const appliedThreat = oneThreatYamlV1.replace(
  '      - element-1\nlastIssuedThreatNumber',
  '      - element-1\n    appliesToModel: true\nlastIssuedThreatNumber',
);

const appliedThreatInVersion2 = appliedThreat
  .replace('formatVersion: 1', 'formatVersion: 2')
  .replace('    mitigation: ""\n', '');

const withExtras = `${oneThreatYamlV1.replace(
  '    number: 1',
  '    number: 1\n    likelihood: high',
)}notes: kept nowhere\n`;

const oneFlowInVersion2 = oneFlowDocument
  .replace('formatVersion: 1', 'formatVersion: 2')
  .replace('    mitigation: ""\n', '');

const accentOn = (text: string, name: string, accent: string) =>
  text.replace(
    `        name: ${name}\n        description: ""\n        outOfScope: false\n        reasonOutOfScope: ""\n`,
    (held) => `${held}        accent: ${accent}\n`,
  );

const noteWithAccent = oneFlowInVersion2.replace(
  'threats:',
  [
    '      - kind: text',
    '        id: element-4',
    '        name: Reminder',
    '        description: ""',
    '        outOfScope: false',
    '        reasonOutOfScope: ""',
    '        accent: s1',
    '        position:',
    '          x: 0',
    '          y: 200',
    '        size:',
    '          width: 10',
    '          height: 10',
    '        text: Review yearly',
    'threats:',
  ].join('\n'),
);

function readingOf(text: string) {
  const result = readSaerskrivenYaml(text);
  return Result.isSuccess(result) ? result.success : undefined;
}

function failureOf(text: string) {
  const result = readSaerskrivenYaml(text);
  return Result.isFailure(result) ? result.failure : undefined;
}

function modelOfDocumentIn(text: string) {
  const read = readSaerskrivenYaml(text);
  return Result.isFailure(read)
    ? undefined
    : Result.getOrUndefined(readSaerskrivenYamlDocument(read.success.source));
}

function accentsOf(text: string) {
  return drawnAt(readingOf(text)?.model).map((element) => element.accent);
}

function linksOf(text: string) {
  return readingOf(text)?.model.threats.map(
    ({ appliesToModel }) => appliesToModel,
  );
}

function parsedAssumption(text: string): object {
  const [assumption] = saerskrivenYamlV2WireSchema.parse(
    parse(text),
  ).assumptions;
  return assumption ?? {};
}

function issuePathsOf(text: string) {
  const failure = failureOf(text);
  return failure === undefined
    ? []
    : readFailureIssues(failure).map((issue) => issue.path);
}

describe('a Saerskriven YAML read', () => {
  it('refuses a file with no formatVersion at that path', () => {
    const without = minimalYamlV1.replace('formatVersion: 1\n', '');
    expect(failureOf(without)?._tag).toBe('InvalidWireDocument');
    expect(issuePathsOf(without)).toEqual([['formatVersion']]);
  });

  it('refuses a file stamped above every version it reads, naming the stamp and those versions', () => {
    const later = minimalYamlV1.replace('formatVersion: 1', 'formatVersion: 4');
    expect(failureOf(later)).toEqual(
      ReadFailure.LaterFormatVersion({ stated: 4, read: [1, 2, 3] }),
    );
  });

  it('refuses a file stamped with no version any release writes at that path', () => {
    const unwritten = minimalYamlV1.replace(
      'formatVersion: 1',
      'formatVersion: 0',
    );
    expect(failureOf(unwritten)?._tag).toBe('InvalidWireDocument');
    expect(issuePathsOf(unwritten)).toEqual([['formatVersion']]);
  });

  it('refuses a version 2 file broken below formatVersion with a path into it', () => {
    expect(issuePathsOf(threatlessAssumptionInVersion2)).toEqual([
      ['assumptions', 0, 'appliesToModel'],
    ]);
  });

  it('refuses text that is not YAML without throwing out of the read', () => {
    expect(failureOf('formatVersion: [1')?._tag).toBe('MalformedText');
  });

  it('refuses a document that is not a mapping', () => {
    expect(failureOf('a plain scalar')?._tag).toBe('InvalidWireDocument');
  });

  it('refuses an alias that closes a cycle rather than following it', () => {
    expect(
      failureOf(
        ['formatVersion: 1', 'metadata: &loop', '  title: *loop', ''].join(
          '\n',
        ),
      )?._tag,
    ).toBe('ExceededReadLimit');
  });

  it('refuses a document the model refuses, with a path into the model', () => {
    const dangling = oneThreatYamlV1.replace(
      '      - element-1',
      '      - element-9',
    );
    expect(failureOf(dangling)?._tag).toBe('InvalidModel');
    expect(issuePathsOf(dangling)).toEqual([['threats', 0, 'elements', 0]]);
  });

  it('refuses a title carrying a character the model refuses, pathed into the model', () => {
    const overridden = minimalYamlV1.replace(
      '  title: Minimal',
      '  title: "Minimal\u202E"',
    );
    expect(failureOf(overridden)?._tag).toBe('InvalidModel');
    expect(issuePathsOf(overridden)).toEqual([['metadata', 'title']]);
  });

  it('refuses a coordinate past 1,000,000 and a width under 1, each pathed into the model', () => {
    const outside = oneThreatYamlV1
      .replace('          x: 0', '          x: 1000001')
      .replace('          width: 10', '          width: 0.5');
    expect(failureOf(outside)?._tag).toBe('InvalidModel');
    expect(issuePathsOf(outside)).toEqual([
      ['diagrams', 0, 'elements', 0, 'position', 'x'],
      ['diagrams', 0, 'elements', 0, 'size', 'width'],
    ]);
  });

  it('reads a valid file with nothing to report', () => {
    expect(readingOf(minimalYamlV1)?.divergences).toEqual([]);
  });

  it('reads a flow written before it had a direction or a pinned side, and one that has both', () => {
    const flowOf = (text: string) =>
      drawnAt(readingOf(text)?.model).find(
        (element) => element.kind === 'flow',
      );
    expect(readingOf(oneFlowDocument)?.divergences).toEqual([]);
    expect(flowOf(oneFlowDocument)).toMatchObject({
      target: { kind: 'attached', element: 'element-2' },
      bidirectional: false,
    });
    expect(flowOf(withPinnedBidirectionalFlow)).toMatchObject({
      target: { kind: 'attached', element: 'element-2', side: 'bottom' },
      bidirectional: true,
    });
  });
});

describe('a version 3 file', () => {
  const oneThreatInVersion3 = saerskrivenYamlText(
    saerskrivenYamlV3Document(readOrThrow(oneThreatYamlV1).model),
  );

  it('reads as the model its version 1 text reads as, with nothing diverging', () => {
    expect(readingOf(oneThreatInVersion3)?.model).toEqual(
      readingOf(oneThreatYamlV1)?.model,
    );
    expect(readingOf(oneThreatInVersion3)?.divergences).toEqual([]);
  });

  it('refuses what the model refuses at the path the file holds it: a placement for geometry, the root element for the rest', () => {
    const outside = oneThreatInVersion3
      .replace('          x: 0', '          x: 1000001')
      .replace('    name: Gateway', '    name: "Gateway\u202E"');
    expect(failureOf(outside)?._tag).toBe('InvalidModel');
    expect(issuePathsOf(outside)).toEqual([
      ['elements', 0, 'name'],
      ['diagrams', 0, 'placements', 0, 'position', 'x'],
    ]);
  });

  it('reads an accent no release knows on a placement as no accent, reported as narrowed and naming the element', () => {
    const reading = readingOf(
      oneThreatInVersion3.replace(
        '      - element: element-1\n',
        '      - element: element-1\n        accent: s9\n',
      ),
    );
    expect(drawnAt(reading?.model)[0]).not.toHaveProperty('accent');
    expect(reading?.divergences).toEqual([
      {
        subject: { kind: 'element', id: 'element-1' },
        detail: { code: 'accent-unknown', parameters: { accent: 's9' } },
        reason: 'narrowed',
      },
    ]);
  });
});

describe('a version 1 assumption that links elements', () => {
  it('reads with its threat links and its element links, reporting nothing', () => {
    const reading = readingOf(
      elementLinkedAssumption(['element-1', 'element-2']),
    );
    expect(reading?.model.assumptions).toEqual([
      {
        id: 'assumption-1',
        prose: 'The ledger is append only.',
        status: 'valid',
        threats: ['threat-1'],
        elements: ['element-1', 'element-2'],
        appliesToModel: false,
      },
    ]);
    expect(reading?.divergences).toEqual([]);
  });

  it('hands back a version 3 source document holding the element links', () => {
    const source = readingOf(
      elementLinkedAssumption(['element-1', 'element-2']),
    )?.source;
    expect(source?.formatVersion).toBe(3);
    expect(source?.assumptions).toEqual([
      {
        id: 'assumption-1',
        prose: 'The ledger is append only.',
        status: 'valid',
        threats: ['threat-1'],
        elements: ['element-1', 'element-2'],
        appliesToModel: false,
      },
    ]);
  });

  it('does not apply to the model when it links elements and no threat', () => {
    expect(
      readingOf(
        elementLinkedAssumption(['element-2']).replace(
          '    threats:\n      - threat-1',
          '    threats: []',
        ),
      )?.model.assumptions,
    ).toEqual([
      expect.objectContaining({
        threats: [],
        elements: ['element-2'],
        appliesToModel: false,
      }),
    ]);
  });

  it('drops an element link naming no element, keeping the rest and reporting the assumption narrowed', () => {
    const reading = readingOf(
      elementLinkedAssumption(['element-9', 'element-1', 'element-8']),
    );
    expect(reading?.model.assumptions).toEqual([
      expect.objectContaining({
        threats: ['threat-1'],
        elements: ['element-1'],
        appliesToModel: false,
      }),
    ]);
    expect(reading?.divergences).toEqual([
      {
        subject: { kind: 'assumption', id: 'assumption-1' },
        detail: {
          code: 'assumption-element-links-unknown',
          parameters: { elements: ['element-9', 'element-8'] },
        },
        reason: 'narrowed',
      },
    ]);
    expect(reading?.source.assumptions[0]?.elements).toEqual(['element-1']);
  });

  it('applies to the model when dropping its element links leaves it no threat and no element', () => {
    const reading = readingOf(
      elementLinkedAssumption(['element-9']).replace(
        '    threats:\n      - threat-1',
        '    threats: []',
      ),
    );
    expect(reading?.model.assumptions).toEqual([
      expect.objectContaining({
        threats: [],
        elements: [],
        appliesToModel: true,
      }),
    ]);
    expect(reading?.divergences).toEqual([
      expect.objectContaining({
        detail: {
          code: 'assumption-element-links-unknown',
          parameters: { elements: ['element-9'] },
        },
        reason: 'narrowed',
      }),
    ]);
  });

  it('is refused where a threat link names no threat, as every version refuses it', () => {
    const failure = failureOf(
      elementLinkedAssumption(['element-1']).replace(
        '    threats:\n      - threat-1',
        '    threats:\n      - threat-9',
      ),
    );
    expect(failure?._tag).toBe('InvalidModel');
  });
});

describe('an assumption that links elements in a later version', () => {
  it('is refused where an element link names no element, as a threat link naming no threat is', () => {
    const failure = failureOf(
      elementLinkedAssumption(['element-1', 'element-9'])
        .replace('formatVersion: 1', 'formatVersion: 2')
        .replace('    mitigation: ""\n', '')
        .replace(
          '      - threat-1\n',
          '      - threat-1\n    appliesToModel: false\n',
        ),
    );
    expect(failure === undefined ? [] : readFailureIssues(failure)).toEqual([
      expect.objectContaining({
        detail: {
          code: 'unknown-element-reference',
          parameters: { id: 'element-9' },
        },
      }),
    ]);
  });

  it('states the key only where the list holds an id, and reads it back', () => {
    const reading = readingOf(
      elementLinkedAssumption(['element-1', 'element-2']),
    );
    const written = reading && writeSaerskrivenYaml(reading.model);
    expect(written?.output).toContain(
      '    elements:\n      - element-1\n      - element-2\n',
    );
    expect(written?.divergences).toEqual([]);
    expect(written && readingOf(written.output)?.model).toEqual(reading?.model);
    const bare = readingOf(elementLinkedAssumption([]));
    const writtenBare = bare && writeSaerskrivenYaml(bare.model);
    expect(
      writtenBare && Object.keys(parsedAssumption(writtenBare.output)),
    ).toEqual(['id', 'prose', 'status', 'threats', 'appliesToModel']);
  });
});

describe('a version 1 assumption that links no threat', () => {
  it('reads as an assumption that applies to the model, reporting nothing', () => {
    const reading = readingOf(threatlessAssumption);
    expect(reading?.model.assumptions).toEqual([
      expect.objectContaining({ threats: [], appliesToModel: true }),
    ]);
    expect(reading?.divergences).toEqual([]);
  });
});

describe('a threat that states its model link', () => {
  it('applies to the model in a version 2 file, and does not where the file leaves the key out', () => {
    expect(readingOf(appliedThreatInVersion2)?.divergences).toEqual([]);
    expect(linksOf(appliedThreatInVersion2)).toEqual([true]);
    expect(
      linksOf(
        appliedThreatInVersion2.replace('    appliesToModel: true\n', ''),
      ),
    ).toEqual([false]);
  });

  it('does not in a version 1 file, which has no such key: the read drops it as undeclared', () => {
    expect(linksOf(appliedThreat)).toEqual([false]);
    expect(readingOf(appliedThreat)?.divergences).toEqual([
      {
        subject: { kind: 'model' },
        detail: {
          code: 'key-undeclared',
          parameters: { path: 'threats.0.appliesToModel' },
        },
        reason: 'undeclared',
      },
    ]);
  });
});

describe('an element that states an accent', () => {
  it('holds one of the eight keys, on a node, a flow and a canvas note, reporting nothing', () => {
    const accented = accentOn(
      accentOn(noteWithAccent, 'Ledger', 's4'),
      'Posts',
      'l1',
    );
    expect(accentsOf(accented)).toEqual([undefined, 's4', 'l1', 's1']);
    expect(readingOf(accented)?.divergences).toEqual([]);
  });

  it.each([
    ...['s5', 'strong', ''].map((unknown) => ({
      unknown,
      on: 'a flow',
      text: accentOn(oneFlowInVersion2, 'Posts', JSON.stringify(unknown)),
      at: 2,
      id: 'element-3',
    })),
    {
      unknown: 'q9',
      on: 'a canvas note',
      text: noteWithAccent.replace('accent: s1', 'accent: q9'),
      at: 3,
      id: 'element-4',
    },
  ])(
    'reads the key "$unknown" on $on as no accent and reports it as narrowed, naming the element and the key',
    ({ unknown, text, at, id }) => {
      const reading = readingOf(text);
      expect(drawnAt(reading?.model)[at]).not.toHaveProperty('accent');
      expect(reading?.divergences).toEqual([
        {
          subject: { kind: 'element', id },
          detail: { code: 'accent-unknown', parameters: { accent: unknown } },
          reason: 'narrowed',
        },
      ]);
    },
  );

  it('loses an unknown key at the next write, which states no accent for that element', () => {
    const reading = readingOf(accentOn(oneFlowInVersion2, 'Posts', 's5'));
    expect(
      reading && writeSaerskrivenYaml(reading.model, reading.source).output,
    ).not.toContain('accent');
  });

  it('is dropped as undeclared in a version 1 file, which does not declare the key', () => {
    const versionOne = readingOf(accentOn(oneFlowDocument, 'Ledger', 's4'));
    expect(drawnAt(versionOne?.model)[1]).not.toHaveProperty('accent');
    expect(versionOne?.divergences).toEqual([
      {
        subject: { kind: 'model' },
        detail: {
          code: 'key-undeclared',
          parameters: { path: 'diagrams.0.elements.1.accent' },
        },
        reason: 'undeclared',
      },
    ]);
  });
});

describe('a version 1 threat that carries mitigation text', () => {
  it.each([
    ['mitigated', 'implemented'],
    ['open', 'proposed'],
    ['accepted-risk', 'proposed'],
  ])(
    'reads on a %s threat as one %s record linked to it, holding the text, reporting nothing',
    (threatStatus, recordStatus) => {
      const reading = readingOf(withMitigationText(threatStatus));
      expect(reading?.model.mitigations).toEqual([
        {
          id: 'threat-1-mitigation',
          title: '',
          prose: 'Sign every request.',
          status: recordStatus,
          threats: ['threat-1'],
        },
      ]);
      expect(reading?.divergences).toEqual([]);
    },
  );

  it('reads as no record when the text is empty', () => {
    expect(readingOf(oneThreatYamlV1)?.model.mitigations).toEqual([]);
  });

  it('keeps a record the file holds under the id the text would take, beside a distinct one', () => {
    expect(
      readingOf(withMitigationRecord('threat-1-mitigation'))?.model.mitigations,
    ).toEqual([
      expect.objectContaining({
        id: 'threat-1-mitigation',
        title: 'Mutual TLS',
        status: 'verified',
      }),
      expect.objectContaining({
        id: 'threat-1-mitigation-2',
        prose: 'Sign every request.',
        status: 'proposed',
      }),
    ]);
  });

  it('hands back a source document holding the record and no text', () => {
    const source = readingOf(withMitigationText('mitigated'))?.source;
    expect(
      source?.threats.map((threat) => Object.hasOwn(threat, 'mitigation')),
    ).toEqual([false]);
    expect(source?.mitigations.map(({ id }) => id)).toEqual([
      'threat-1-mitigation',
    ]);
  });

  it('writes back onto its source reporting nothing, and reads back as the same model', () => {
    const reading = readingOf(withMitigationText('mitigated'));
    const written =
      reading && writeSaerskrivenYaml(reading.model, reading.source);
    expect(written?.divergences).toEqual([]);
    const again = written && readingOf(written.output);
    expect(again?.model).toEqual(reading?.model);
    expect(again?.divergences).toEqual([]);
  });
});

describe('a Saerskriven YAML document mapped without its text', () => {
  it.each([
    {
      named: 'an assumption that links elements, keeping the links',
      text: elementLinkedAssumption(['element-1', 'element-2']),
      readAs: elementLinkedAssumption(['element-1', 'element-2']),
    },
    {
      named: 'a threat whose text meets a record holding its id',
      text: withMitigationRecord('threat-1-mitigation'),
      readAs: withMitigationRecord('threat-1-mitigation'),
    },
  ])(
    'maps $named from its version 1 wire document alone to the model its text reads as',
    ({ text, readAs }) => {
      expect(
        Result.getOrUndefined(
          readSaerskrivenYamlDocument(
            saerskrivenYamlWireSchema.parse(parse(text)),
          ),
        ),
      ).toEqual(readingOf(readAs)?.model);
    },
  );

  it.each([
    { named: 'a version 1 flow', text: oneFlowDocument },
    {
      named: 'an assumption that links no threat',
      text: threatlessAssumption,
    },
    {
      named: 'a threat that applies to the model',
      text: appliedThreatInVersion2,
    },
  ])(
    'maps $named from the version 2 source a read hands back to the model its text reads as',
    ({ text }) => {
      expect(modelOfDocumentIn(text)).toEqual(readingOf(text)?.model);
    },
  );

  it('defaults a key the document was written before the format declared', () => {
    expect(
      drawnAt(modelOfDocumentIn(oneFlowDocument)).find(
        (element) => element.kind === 'flow',
      ),
    ).toMatchObject({ bidirectional: false });
  });
});

describe('a key the wire schema does not declare', () => {
  it('is dropped from the model rather than refusing the file', () => {
    expect(readingOf(withExtras)?.model).toEqual(
      readingOf(oneThreatYamlV1)?.model,
    );
  });

  it('is reported as undeclared, naming its path in the file', () => {
    expect(readingOf(withExtras)?.divergences).toEqual([
      {
        subject: { kind: 'model' },
        detail: {
          code: 'key-undeclared',
          parameters: { path: 'threats.0.likelihood' },
        },
        reason: 'undeclared',
      },
      {
        subject: { kind: 'model' },
        detail: { code: 'key-undeclared', parameters: { path: 'notes' } },
        reason: 'undeclared',
      },
    ]);
  });
});

const oneThreatInVersion2 = oneThreatYamlV1
  .replace('formatVersion: 1', 'formatVersion: 2')
  .replace('    mitigation: ""\n', '');

const linkedThreat = (links: readonly string[]) =>
  oneThreatInVersion2.replace(
    '    description: ""\n    elements:',
    ['    description: ""', ...links, '    elements:'].join('\n'),
  );

describe('the links of a record', () => {
  it('read on an element and a threat of a version 2 file, and write back only where a record holds one', () => {
    const text = linkedThreat([
      '    links:',
      '      - label: "[Ticket](javascript:x) #1"',
      '        url: https://tracker.test/1?a=b#c',
    ]).replace(
      '        description: ""\n        outOfScope',
      [
        '        description: ""',
        '        links:',
        '          - label: Source',
        '            url: http://git.test/gateway.ts',
        '        outOfScope',
      ].join('\n'),
    );
    const reading = readingOf(text);
    expect(reading?.divergences).toEqual([]);
    expect(reading?.model.threats[0]?.links).toEqual([
      {
        label: '[Ticket](javascript:x) #1',
        url: 'https://tracker.test/1?a=b#c',
      },
    ]);
    expect(reading?.model.elements[0]?.links).toEqual([
      { label: 'Source', url: 'http://git.test/gateway.ts' },
    ]);
    const written = reading && writeSaerskrivenYaml(reading.model);
    expect(written?.output).toContain(
      '    description: ""\n    links:\n      - label: "[Ticket](javascript:x) #1"\n        url: https://tracker.test/1?a=b#c\n    elements:',
    );
    expect(written && readingOf(written.output)?.model).toEqual(reading?.model);
    const bare = readingOf(linkedThreat(['    links: []']));
    const plain = readingOf(oneThreatInVersion2);
    expect(bare?.model.threats[0]).not.toHaveProperty('links');
    expect(bare && writeSaerskrivenYaml(bare.model).output).toBe(
      plain && writeSaerskrivenYaml(plain.model).output,
    );
  });

  it('refuse a file at the link the model refuses', () => {
    const refused = linkedThreat([
      '    links:',
      '      - label: Fine',
      '        url: https://tracker.test/1',
      '      - label: Credentials',
      '        url: https://user:secret@tracker.test/2',
    ]);
    expect(failureOf(refused)?._tag).toBe('InvalidModel');
    expect(issuePathsOf(refused)).toEqual([['threats', 0, 'links', 1, 'url']]);
  });

  it('are dropped as undeclared in a version 1 file, which does not declare the key', () => {
    const reading = readingOf(
      oneThreatYamlV1.replace(
        '    description: ""\n    mitigation',
        '    description: ""\n    links: []\n    mitigation',
      ),
    );
    expect(reading?.divergences).toEqual([
      {
        subject: { kind: 'model' },
        detail: {
          code: 'key-undeclared',
          parameters: { path: 'threats.0.links' },
        },
        reason: 'undeclared',
      },
    ]);
  });
});

const tagged = (tags: readonly string[]) =>
  linkedThreat(tags).replace(
    '        description: ""\n        outOfScope',
    [
      '        description: ""',
      '        tags:',
      '          - "  release-2 "',
      '          - "*v2* [x](#y)"',
      '          - release-2',
      '        outOfScope',
    ].join('\n'),
  );

describe('the tags of an element and a threat', () => {
  it('read trimmed and once each from a version 2 file, and write back only where a record carries one', () => {
    const reading = readingOf(
      tagged(['    tags:', '      - Team', '      - team']),
    );
    expect(reading?.divergences).toEqual([]);
    expect(reading?.model.elements[0]?.tags).toEqual([
      'release-2',
      '*v2* [x](#y)',
    ]);
    expect(reading?.model.threats[0]?.tags).toEqual(['Team', 'team']);
    const written = reading && writeSaerskrivenYaml(reading.model);
    expect(written?.output).toContain(
      '    description: ""\n    tags:\n      - Team\n      - team\n    elements:',
    );
    expect(written && readingOf(written.output)?.model).toEqual(reading?.model);
    const bare = readingOf(linkedThreat(['    tags: []']));
    const plain = readingOf(oneThreatInVersion2);
    expect(bare?.model.threats[0]).not.toHaveProperty('tags');
    expect(bare && writeSaerskrivenYaml(bare.model).output).toBe(
      plain && writeSaerskrivenYaml(plain.model).output,
    );
  });

  it('refuse a file at the tag the model refuses', () => {
    const refused = linkedThreat(['    tags:', '      - fine', '      - "  "']);
    expect(failureOf(refused)?._tag).toBe('InvalidModel');
    expect(issuePathsOf(refused)).toEqual([['threats', 0, 'tags', 1]]);
  });

  it('refuse a file at the place in the file of the tag the model refuses, a tag held twice before it counted twice', () => {
    const refused = linkedThreat([
      '    tags:',
      '      - fine',
      '      - " fine"',
      '      - "  "',
    ]);
    expect(failureOf(refused)?._tag).toBe('InvalidModel');
    expect(issuePathsOf(refused)).toEqual([['threats', 0, 'tags', 2]]);
    const element = tagged(['    tags:', '      - fine']).replace(
      '          - release-2\n',
      '          - release-2\n          - "x\\ny"\n',
    );
    expect(failureOf(element)?._tag).toBe('InvalidModel');
    expect(issuePathsOf(element)).toEqual([
      ['diagrams', 0, 'elements', 0, 'tags', 3],
    ]);
  });
});
