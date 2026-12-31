import { saerskrivenYamlCodec } from '@saerskriven/formats';
import {
  assumptionOf,
  boxAt,
  committedText,
  mitigationOf,
  modelWith,
  parsedFixture,
  threatOf,
} from '@saerskriven/model/fixtures';
import { editableModel } from './edit.fixtures.js';
import {
  answerOf,
  crowdedRecords,
  crowdedRecordsTree,
  forgedIdsTree,
  forgedLinesIn,
  recordLinksTree,
  refusalOf,
  treeHolding,
} from './read-tools.fixtures.js';
import { renderRecordSearch, searchRecords } from './search-records.js';

const workspace = recordLinksTree();

const twoSided = modelWith({
  diagrams: [
    { id: 'left', title: 'Left side', elements: [boxAt('el-left', 0, 0)] },
    { id: 'right', title: 'Right side', elements: [boxAt('el-right', 0, 0)] },
  ],
  threats: [
    threatOf({ number: 1, elements: ['el-left'] }),
    threatOf({ number: 2, elements: ['el-right'] }),
    threatOf({ number: 3, appliesToModel: true }),
  ],
  mitigations: [
    mitigationOf({ id: 'mitigation-left', threats: ['threat-1'] }),
    mitigationOf({ id: 'mitigation-right', threats: ['threat-2'] }),
    mitigationOf({ id: 'mitigation-model', threats: ['threat-3'] }),
  ],
  assumptions: [
    assumptionOf({ id: 'assumption-left', threats: [], elements: ['el-left'] }),
    assumptionOf({ id: 'assumption-model', threats: [], appliesToModel: true }),
  ],
});

const search = (args: Parameters<typeof searchRecords>[1]) =>
  answerOf(searchRecords(workspace, args));

const idsOf = (args: Parameters<typeof searchRecords>[1]) =>
  search(args).records.map(({ kind, id }) => `${kind} ${id}`);

const forgedIn = (format: 'concise' | 'detailed') =>
  forgedLinesIn(
    renderRecordSearch(
      answerOf(searchRecords(forgedIdsTree(), { response_format: format })),
    ),
  );

const linkedToTheThreat = [
  'mitigation mitigation-tls',
  'assumption assumption-managed-db',
  'assumption assumption-reviewed',
];

const linkedToNothing = [
  'mitigation mitigation-rotate-keys',
  'assumption assumption-staging-wiped',
];

const marked = (format: 'concise' | 'detailed') =>
  search({ response_format: format })
    .records.filter(({ unlinked }) => unlinked)
    .map(({ kind, id }) => `${kind} ${id}`);

describe('what saer_find finds among records', () => {
  it('matches every record, those linked to nothing included, mitigations first', () => {
    expect(idsOf({ response_format: 'concise' })).toEqual([
      'mitigation mitigation-tls',
      'mitigation mitigation-rotate-keys',
      'assumption assumption-managed-db',
      'assumption assumption-reviewed',
      'assumption assumption-hand-written',
      'assumption assumption-staging-wiped',
    ]);
  });

  it('keeps only the kind a call names', () => {
    expect(idsOf({ kind: 'mitigation', response_format: 'concise' })).toEqual([
      'mitigation mitigation-tls',
      'mitigation mitigation-rotate-keys',
    ]);
  });

  it('keeps only the id a call names, and matches nothing for an id no record carries', () => {
    expect(
      idsOf({ id: 'assumption-reviewed', response_format: 'concise' }),
    ).toEqual(['assumption assumption-reviewed']);
    expect(idsOf({ id: 'no-such-record', response_format: 'concise' })).toEqual(
      [],
    );
  });

  it('keeps only the status a call names', () => {
    expect(
      idsOf({ status: 'invalidated', response_format: 'concise' }),
    ).toEqual(['assumption assumption-staging-wiped']);
  });

  it('keeps the records linked to the threat a call names, by id or by number', () => {
    expect(
      idsOf({ threat: 'threat-tamper-order', response_format: 'concise' }),
    ).toEqual(linkedToTheThreat);
    expect(idsOf({ threat: '1', response_format: 'concise' })).toEqual(
      linkedToTheThreat,
    );
  });

  it('refuses a threat the model does not hold', () => {
    expect(
      refusalOf(
        searchRecords(workspace, {
          threat: '9999',
          response_format: 'concise',
        }),
      )[0],
    ).toContain('holds no threat "9999"');
  });

  it('keeps only the records linked to nothing, or only the others', () => {
    expect(idsOf({ unlinked: true, response_format: 'concise' })).toEqual(
      linkedToNothing,
    );
    expect(idsOf({ unlinked: false, response_format: 'concise' })).toEqual([
      ...linkedToTheThreat,
      'assumption assumption-hand-written',
    ]);
  });

  it('leaves out of a concise row an empty list, and of either a model link it lacks', () => {
    const rows = search({ response_format: 'concise' }).records;
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(Object.values(row)).not.toContainEqual([]);
      expect(Object.values(row)).not.toContain(false);
    }
    for (const row of search({ response_format: 'detailed' }).records) {
      expect(Object.values(row)).not.toContain(false);
    }
  });

  it('marks the records linked to nothing in every row, in both forms', () => {
    expect({
      concise: marked('concise'),
      detailed: marked('detailed'),
    }).toEqual({ concise: linkedToNothing, detailed: linkedToNothing });
  });

  it('looks for its query in the id, the title and the prose of each record', () => {
    expect(
      idsOf({ query: 'STAGING-WIPED', response_format: 'concise' }),
    ).toEqual(['assumption assumption-staging-wiped']);
    expect(idsOf({ query: 'SIGNING', response_format: 'concise' })).toEqual([
      'mitigation mitigation-rotate-keys',
    ]);
    expect(
      idsOf({ query: 'pin the certificate', response_format: 'concise' }),
    ).toEqual(['mitigation mitigation-tls']);
    expect(idsOf({ query: 'by hand', response_format: 'concise' })).toEqual([
      'assumption assumption-hand-written',
    ]);
  });
});

const proseOf = (format: 'concise' | 'detailed') =>
  search({ threat: '1', response_format: format }).records.map(
    ({ kind, prose }) => `${kind} ${prose ?? 'none'}`,
  );

describe('the row of a mitigation with no title', () => {
  const [held] = editableModel.mitigations;
  const untitled = treeHolding(
    saerskrivenYamlCodec.write(
      parsedFixture({
        ...editableModel,
        mitigations: [
          held,
          {
            ...held,
            id: 'mitigation-untitled',
            title: '',
            prose:
              'The payment service keeps an append-only log of every order it takes, signed with a key that the operators cannot read.',
          },
          { ...held, id: 'mitigation-bare', title: '', prose: '' },
        ],
      }),
    ).output,
  );
  const found = (format: 'concise' | 'detailed') =>
    answerOf(
      searchRecords(untitled, { kind: 'mitigation', response_format: format }),
    );
  const openings = (format: 'concise' | 'detailed') =>
    found(format).records.map((row) => 'opening' in row && row.opening);

  it('carries the opening words of its prose, cut at a word, in a concise read alone', () => {
    expect(openings('concise')).toEqual([
      false,
      'The payment service keeps an append-only log of every order it takes, signed with a key that the…',
      false,
    ]);
    expect(openings('detailed')).toEqual([false, false, false]);
  });

  it('has no title in a concise read', () => {
    expect(
      found('concise').records.map((row) => 'title' in row && row.title),
    ).toEqual([held?.title, false, false]);
  });

  it('says in its text that the words are no title', () => {
    expect(renderRecordSearch(found('concise'))).toContain(
      '  mitigation "mitigation-untitled" (proposed, untitled): The payment service keeps an append-only log of every order it takes, signed with a key that the…',
    );
  });
});

describe('the text of a record search', () => {
  it('names each record, its text, its links, and the records linked to nothing', () => {
    const found = search({ response_format: 'concise' });
    expect(renderRecordSearch(found)).toEqual([
      'file: model.yaml',
      'format: saerskriven-yaml',
      'saves as: version 2',
      `revision: ${found.revision}`,
      'matches: 6',
      'records:',
      '  mitigation "mitigation-tls" (proposed): TLS on the order flow',
      '    threats: "threat-tamper-order"',
      '  mitigation "mitigation-rotate-keys" (implemented, linked to nothing): Rotate the signing keys',
      '    threats: none',
      '  assumption "assumption-managed-db" (valid): The order database encrypts its disks.',
      '    threats: "threat-tamper-order"',
      '  assumption "assumption-reviewed" (valid, applies to the model): The order database encrypts its disks.',
      '    threats: "threat-tamper-order"',
      '  assumption "assumption-hand-written" (valid, applies to the model): This model is kept true by hand.',
      '    threats: none',
      '  assumption "assumption-staging-wiped" (invalidated, linked to nothing): The staging copy is wiped every night.',
      '    threats: none',
    ]);
  });

  it('adds the prose of each mitigation beneath its labels where detail is asked for', () => {
    const found = search({ response_format: 'detailed' });
    expect(renderRecordSearch(found).slice(4)).toEqual([
      'matches: 6',
      'records:',
      '  mitigation "mitigation-tls" (proposed): TLS on the order flow',
      '    threats: "threat-tamper-order"',
      '      Terminate TLS at the perimeter and pin the certificate.',
      '  mitigation "mitigation-rotate-keys" (implemented, linked to nothing): Rotate the signing keys',
      '    threats: none',
      '  assumption "assumption-managed-db" (valid): The order database encrypts its disks.',
      '    threats: "threat-tamper-order"',
      '  assumption "assumption-reviewed" (valid, applies to the model): The order database encrypts its disks.',
      '    threats: "threat-tamper-order"',
      '  assumption "assumption-hand-written" (valid, applies to the model): This model is kept true by hand.',
      '    threats: none',
      '  assumption "assumption-staging-wiped" (invalidated, linked to nothing): The staging copy is wiped every night.',
      '    threats: none',
    ]);
  });

  it("leaves a mitigation's prose out of a concise row and keeps an assumption's", () => {
    expect({
      concise: proseOf('concise'),
      detailed: proseOf('detailed'),
    }).toEqual({
      concise: [
        'mitigation none',
        'assumption The order database encrypts its disks.',
        'assumption The order database encrypts its disks.',
      ],
      detailed: [
        'mitigation Terminate TLS at the perimeter and pin the certificate.',
        'assumption The order database encrypts its disks.',
        'assumption The order database encrypts its disks.',
      ],
    });
  });

  it('forges no line out of a threat id, a title or prose carrying a line feed, in either form', () => {
    expect({
      concise: forgedIn('concise'),
      detailed: forgedIn('detailed'),
    }).toEqual({ concise: [], detailed: [] });
  });
});

describe('a record listing past its limit', () => {
  const crowded = answerOf(
    searchRecords(crowdedRecordsTree(), { response_format: 'concise' }),
  );

  it('carries the rest of the listing from the offset it names', () => {
    const next = answerOf(
      searchRecords(crowdedRecordsTree(), {
        response_format: 'concise',
        offset: crowded.counts.nextOffset,
      }),
    );
    const numbered = Array.from({ length: crowdedRecords }, (unused, index) =>
      String(index + 1),
    );
    expect([...crowded.records, ...next.records].map(({ id }) => id)).toEqual([
      ...numbered.map((number) => `mitigation-${number}`),
      ...numbered.map((number) => `assumption-${number}`),
    ]);
    expect({
      first: crowded.counts.nextOffset,
      next: next.counts.nextOffset,
    }).toEqual({ first: crowded.records.length, next: undefined });
  });

  it('names the offset of its next page and the arguments that narrow it', () => {
    const steering = renderRecordSearch(crowded).join('\n');
    expect(steering).toContain('`offset` 50 for the next page');
    expect(steering).toContain('Narrow it with `kind`');
  });
});

describe('the records behind a diagram', () => {
  const shared = treeHolding(saerskrivenYamlCodec.write(twoSided).output);

  const behind = (diagram: string) =>
    answerOf(
      searchRecords(shared, { diagram, response_format: 'concise' }),
    ).records.map(({ id }) => id);

  it('keeps those linked to a threat on an element it draws, and the assumptions linking such an element', () => {
    expect(behind('left')).toEqual(['mitigation-left', 'assumption-left']);
    expect(behind('Right side')).toEqual(['mitigation-right']);
  });

  it('refuses a diagram the model does not hold', () => {
    expect(
      refusalOf(
        searchRecords(shared, {
          diagram: 'no-such-diagram',
          response_format: 'concise',
        }),
      ).join(' '),
    ).toContain('no-such-diagram');
  });
});

describe('the records linking an element', () => {
  const complete = treeHolding(
    committedText('saerskriven/feature-complete.yaml'),
  );

  it('keeps only the assumptions that link it, and says so in their lines', () => {
    const answer = answerOf(
      searchRecords(complete, {
        element: 'store-archive',
        response_format: 'concise',
      }),
    );
    expect(answer.records.map(({ id }) => id)).toEqual([
      'assumption-invalidated',
    ]);
    expect(renderRecordSearch(answer)).toContain(
      '    elements: "store-archive"',
    );
  });

  it('matches nothing for an element no assumption links, or no element at all', () => {
    for (const element of ['actor-patient', 'no-such-element']) {
      expect(
        answerOf(
          searchRecords(complete, { element, response_format: 'concise' }),
        ).records,
      ).toEqual([]);
    }
  });
});
