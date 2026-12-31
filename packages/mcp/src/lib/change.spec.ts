import { sharedModel, softHyphen } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import type { Model } from '@saerskriven/model';
import { changeHelp, renderChangeHelp } from './change-help.js';
import {
  changeSteps,
  helpTopics,
  readChanges,
  topicJsonSchema,
} from './change.js';
import { editableModel } from './edit.fixtures.js';
import { applySteps } from './edits.js';

type Raw = Parameters<typeof readChanges>[0][number];

const read = (raw: readonly Raw[]) => readChanges(raw);

const refusal = (raw: readonly Raw[]): readonly string[] => {
  const result = read(raw);
  return Result.isFailure(result) ? result.failure : [];
};

const applied = (raw: readonly Raw[], model: Model = editableModel) =>
  Result.flatMap(
    Result.mapError(read(raw), (lines) => ({ index: -1, lines })),
    (changes) =>
      Result.mapError(applySteps(model, changeSteps(changes)), (refused) => ({
        index: refused.index,
        lines: [refused.failure._tag],
      })),
  );

const modelAfter = (raw: readonly Raw[]): Model =>
  Result.getOrThrow(applied(raw)).model;

const reasonOf = (raw: Raw): string =>
  JSON.stringify(
    applySteps(editableModel, changeSteps(Result.getOrThrow(read([raw])))),
  );

describe('reading a batch of changes', () => {
  it.each([
    ['threat', 'title'],
    ['threat', 'description'],
    ['mitigation', 'title'],
    ['mitigation', 'prose'],
    ['assumption', 'prose'],
  ] as const)(
    'refuses a character no text takes in the %s field %s',
    (record, field) => {
      expect(
        refusal([
          {
            op: 'put',
            record,
            id: 'record-held',
            [field]: `Re${softHyphen}worded`,
          },
        ]).join(' '),
      ).toContain(field);
    },
  );

  it('reads a put and a remove of every record kind', () => {
    expect(
      Result.isSuccess(
        read([
          { op: 'put', record: 'diagram', id: 'diagram-new', title: 'New' },
          { op: 'put', record: 'metadata', owner: 'Someone' },
          {
            op: 'put',
            record: 'threat',
            id: 'threat-tamper-order',
            title: 'T',
          },
          { op: 'put', record: 'mitigation', id: 'mitigation-tls', title: 'M' },
          {
            op: 'put',
            record: 'assumption',
            id: 'assumption-managed-db',
            prose: 'A',
          },
          { op: 'put', record: 'element', id: 'element-db', name: 'Store' },
          { op: 'remove', record: 'element', id: 'element-note' },
        ]),
      ),
    ).toBe(true);
  });

  it('refuses a field the op does not take, naming the field, the index and the help topic', () => {
    expect(
      refusal([
        { op: 'put', record: 'diagram', id: 'diagram-main', title: 'Main' },
        { op: 'put', record: 'element', id: 'element-db', nmae: 'Store' },
      ]),
    ).toEqual([
      'The change at index 1 (put element) names `nmae`, which it does not take, so none of the batch was applied and the file is as it was.',
      'saer_change_help with topic "element" gives its fields.',
    ]);
  });

  it('refuses a put naming no record, listing the records a put writes', () => {
    expect(refusal([{ op: 'put', id: 'x' }]).at(-1)).toBe(
      '`put` and `remove` need `record`: element, threat, mitigation, assumption, diagram or metadata.',
    );
  });

  it('refuses a removal of the metadata, which is never deleted', () => {
    expect(
      refusal([{ op: 'remove', record: 'metadata', id: 'x' }])[0],
    ).toContain('index 0 (remove)');
  });

  it('gives fields for every help topic', () => {
    for (const topic of helpTopics) {
      expect(topicJsonSchema(topic)).toHaveProperty('properties');
    }
  });
});

describe('a put', () => {
  it('patches only the fields given on a held threat', () => {
    const before = editableModel.threats[0];
    const after = modelAfter([
      {
        op: 'put',
        record: 'threat',
        id: 'threat-tamper-order',
        severity: 'high',
      },
    ]).threats[0];
    expect(after).toEqual({ ...before, severity: 'high' });
  });

  it('reads a category as methodology and category in one string', () => {
    const after = modelAfter([
      {
        op: 'put',
        record: 'threat',
        id: 'threat-tamper-order',
        category: 'STRIDE/repudiation',
      },
    ]).threats[0];
    expect(after?.category).toEqual({
      methodology: 'STRIDE',
      category: 'repudiation',
    });
  });

  it.each([{ position: { x: 0, y: 0 }, offset: { x: 1, y: 0 } }, {}])(
    'refuses a move that gives both or neither of its ways',
    (way) => {
      expect(
        refusal([{ op: 'move_element', element: 'element-db', ...way }])[1],
      ).toContain('either `position` or `offset`');
    },
  );

  it('refuses a category its methodology does not have, listing those it has', () => {
    expect(
      refusal([
        {
          op: 'put',
          record: 'threat',
          id: 'threat-tamper-order',
          category: 'CIA/secrecy',
        },
      ])[1],
    ).toContain('It has confidentiality, integrity, availability.');
  });

  it('creates a threat and a mitigation linking it in one batch, in either order', () => {
    const model = modelAfter([
      {
        op: 'put',
        record: 'mitigation',
        id: 'mitigation-nonce',
        title: 'Nonce per order',
        prose: 'Each order carries a nonce the API checks once.',
        status: 'proposed',
        threats: ['threat-replayed'],
      },
      {
        op: 'put',
        record: 'threat',
        id: 'threat-replayed',
        title: 'Replayed order',
        category: 'STRIDE/spoofing',
        severity: 'medium',
        status: 'open',
        description: 'A captured order is submitted again.',
        elements: ['element-api'],
      },
    ]);
    expect(model.threats.map(({ id }) => id)).toContain('threat-replayed');
    expect(
      model.mitigations.find(({ id }) => id === 'mitigation-nonce')?.threats,
    ).toEqual(['threat-replayed']);
  });

  it('refuses a new threat missing the fields a threat needs, applying none of the batch', () => {
    expect(
      Result.isFailure(
        applied([
          { op: 'put', record: 'diagram', id: 'diagram-new', title: 'New' },
          { op: 'put', record: 'threat', id: 'threat-thin', title: 'Thin' },
        ]),
      ),
    ).toBe(true);
  });

  it('renames a held element and keeps the rest of it', () => {
    const before = editableModel.elements.find(({ id }) => id === 'element-db');
    const after = modelAfter([
      { op: 'put', record: 'element', id: 'element-db', name: 'Order store' },
    ]).elements.find(({ id }) => id === 'element-db');
    expect(after).toEqual({ ...before, name: 'Order store' });
  });

  it('adds a new element to the diagram it names', () => {
    const model = modelAfter([
      {
        op: 'put',
        record: 'element',
        id: 'element-queue',
        kind: 'store',
        name: 'Order queue',
        diagram: 'diagram-main',
        placement: 'auto',
      },
    ]);
    expect(model.elements.find(({ id }) => id === 'element-queue')?.kind).toBe(
      'store',
    );
  });

  it('refuses a kind change on a held element', () => {
    expect(
      applied([
        { op: 'put', record: 'element', id: 'element-db', kind: 'process' },
      ]),
    ).toMatchObject({ failure: { index: 0, lines: ['RefusedChange'] } });
  });

  it('refuses a field of another kind on a held element, naming it', () => {
    expect(
      applied([
        {
          op: 'put',
          record: 'element',
          id: 'element-api',
          name: 'API',
          isEncrypted: true,
          containedElements: [],
        },
      ]),
    ).toMatchObject({ failure: { index: 0, lines: ['RefusedChange'] } });
  });

  it('refuses a field of another kind on a new element', () => {
    expect(
      applied([
        {
          op: 'put',
          record: 'element',
          id: 'element-auditor',
          kind: 'actor',
          name: 'Auditor',
          diagram: 'diagram-main',
          placement: 'auto',
          bidirectional: true,
        },
      ]),
    ).toMatchObject({ failure: { index: 0, lines: ['RefusedChange'] } });
  });

  it('reads a known methodology in any case as that methodology', () => {
    const after = modelAfter([
      {
        op: 'put',
        record: 'threat',
        id: 'threat-tamper-order',
        category: 'stride/repudiation',
      },
    ]).threats[0];
    expect(after?.category).toEqual({
      methodology: 'STRIDE',
      category: 'repudiation',
    });
  });

  it('refuses a diagram put naming a diagram by its title', () => {
    expect(
      applied([
        { op: 'put', record: 'diagram', id: 'Main data flow', title: 'Orders' },
      ]),
    ).toMatchObject({ failure: { index: 0, lines: ['RefusedChange'] } });
  });

  it.each([
    { record: 'element', id: 'element-db' },
    { record: 'element', id: 'element-db', unset: [] },
    { record: 'threat', id: 'threat-tamper-order' },
    { record: 'mitigation', id: 'mitigation-tls' },
    { record: 'assumption', id: 'assumption-managed-db' },
    { record: 'metadata' },
  ] as const)(
    'refuses a put of what the model holds that names no field to change: %j',
    (put) => {
      expect(applied([{ op: 'put', ...put }])).toMatchObject({
        failure: { index: 0, lines: ['RefusedChange'] },
      });
    },
  );

  it('refuses a diagram on a held element that no drawing field uses', () => {
    expect(
      applied([
        {
          op: 'put',
          record: 'element',
          id: 'element-db',
          name: 'Orders',
          diagram: 'diagram-main',
        },
      ]),
    ).toMatchObject({ failure: { index: 0, lines: ['RefusedChange'] } });
  });

  it('refuses a threat put naming a threat by its number', () => {
    expect(
      applied([{ op: 'put', record: 'threat', id: '12', severity: 'high' }], {
        ...editableModel,
        threats: editableModel.threats.map((threat) => ({
          ...threat,
          number: 12,
        })),
      }),
    ).toMatchObject({ failure: { index: 0, lines: ['RefusedChange'] } });
  });

  it('refuses an accent to clear on a new element', () => {
    expect(
      applied([
        {
          op: 'put',
          record: 'element',
          id: 'element-auditor',
          kind: 'actor',
          name: 'Auditor',
          diagram: 'diagram-main',
          placement: 'auto',
          accent: 'none',
        },
      ]),
    ).toMatchObject({ failure: { index: 0, lines: ['RefusedChange'] } });
  });

  it('refuses a new element that names no diagram', () => {
    expect(
      applied([
        {
          op: 'put',
          record: 'element',
          id: 'element-queue',
          kind: 'store',
          name: 'Order queue',
        },
      ]),
    ).toMatchObject({ failure: { index: 0 } });
  });

  it('renames a held diagram and adds a new one', () => {
    const model = modelAfter([
      { op: 'put', record: 'diagram', id: 'diagram-main', title: 'Orders' },
      { op: 'put', record: 'diagram', id: 'diagram-new', title: 'New' },
    ]);
    expect(model.diagrams.map(({ id, title }) => [id, title])).toEqual([
      ['diagram-main', 'Orders'],
      ['diagram-empty', 'Nothing drawn yet'],
      ['diagram-new', 'New'],
    ]);
  });

  it('patches the model metadata', () => {
    expect(
      modelAfter([{ op: 'put', record: 'metadata', owner: 'Security team' }])
        .metadata,
    ).toEqual({ ...editableModel.metadata, owner: 'Security team' });
  });

  it.each([
    ['threat', 'threat-tamper-order', 'description'],
    ['mitigation', 'mitigation-tls', 'prose'],
    ['assumption', 'assumption-managed-db', 'prose'],
    ['element', 'element-note', 'text'],
  ] as const)(
    'adds a paragraph to, and replaces words in, a held text of a %s',
    (record, id, field) => {
      const put = (value: unknown) => ({
        op: 'put' as const,
        record,
        id,
        [field]: value,
      });
      const after = modelAfter([
        put('It holds once.'),
        put({ replace: 'once', with: 'twice' }),
        put({ append: 'And it ends here.' }),
      ]);
      expect(
        [
          ...after.threats,
          ...after.mitigations,
          ...after.assumptions,
          ...after.elements,
        ].find((held) => held.id === id),
      ).toHaveProperty(field, 'It holds twice.\n\nAnd it ends here.');
    },
  );

  it('changes the description of the model the same way, and starts it where it is empty', () => {
    expect(
      modelAfter([
        { op: 'put', record: 'metadata', description: '' },
        { op: 'put', record: 'metadata', description: { append: 'One.' } },
        { op: 'put', record: 'metadata', description: { append: 'Two.' } },
      ]).metadata.description,
    ).toBe('One.\n\nTwo.');
  });

  it.each([
    ['nowhere', { replace: 'absent words', with: 'x' }],
    ['2 times', { replace: 'one', with: 'x' }],
    ['2 times', { replace: 'aa', with: 'x' }],
  ])('refuses to replace words a text holds %s', (times, description) => {
    const outcome = applySteps(
      editableModel,
      changeSteps(
        Result.getOrThrow(
          read([
            {
              op: 'put',
              record: 'threat',
              id: 'threat-tamper-order',
              description: 'one and one aaa',
            },
            {
              op: 'put',
              record: 'threat',
              id: 'threat-tamper-order',
              description,
            },
          ]),
        ),
      ),
    );
    expect(Result.isFailure(outcome) && outcome.failure.index).toBe(1);
    expect(JSON.stringify(outcome)).toContain(times);
  });

  it('refuses to add to the text of a record it creates', () => {
    expect(
      Result.getOrThrow(
        Result.flip(
          applied([
            {
              op: 'put',
              record: 'assumption',
              id: 'assumption-new',
              prose: { append: 'More.' },
              appliesToModel: true,
            },
          ]),
        ),
      ),
    ).toEqual({ index: 0, lines: ['RefusedChange'] });
  });

  it('says what else is wrong with a put before it speaks of the text it changes', () => {
    const text = { append: 'More.' };
    expect(
      reasonOf({ op: 'put', record: 'element', id: 'element-api', text }),
    ).toBe(
      reasonOf({
        op: 'put',
        record: 'element',
        id: 'element-api',
        text: 'More.',
      }),
    );
    expect(
      reasonOf({ op: 'put', record: 'element', id: 'element-apo', text }),
    ).not.toContain('add to or replace words');
  });

  it('refuses a text given in both ways at once', () => {
    expect(
      refusal([
        {
          op: 'put',
          record: 'threat',
          id: 'threat-tamper-order',
          description: { append: 'More.', replace: 'one', with: 'x' },
        },
      ]).join(' '),
    ).toContain('description');
  });

  it('refuses a key a change of a text does not take', () => {
    expect(
      refusal([
        {
          op: 'put',
          record: 'threat',
          id: 'threat-tamper-order',
          description: { append: 'More.', after: 'one' },
        },
      ]).join(' '),
    ).toContain('description');
  });

  it('creates an assumption with no threats where none are given', () => {
    const model = modelAfter([
      {
        op: 'put',
        record: 'assumption',
        id: 'assumption-network',
        prose: 'The network is private.',
        status: 'unconfirmed',
        appliesToModel: true,
      },
    ]);
    expect(
      model.assumptions.find(({ id }) => id === 'assumption-network')?.threats,
    ).toEqual([]);
  });
});

describe('a remove', () => {
  it('deletes the record it names', () => {
    expect(
      modelAfter([{ op: 'remove', record: 'mitigation', id: 'mitigation-tls' }])
        .mitigations,
    ).toEqual([]);
  });

  it('refuses a record the model does not hold, applying none of the batch', () => {
    expect(
      applied([
        { op: 'put', record: 'metadata', owner: 'Security team' },
        { op: 'remove', record: 'threat', id: 'threat-nowhere' },
      ]),
    ).toMatchObject({ failure: { index: 1 } });
  });
});

const drawn = (model: Model) =>
  model.diagrams.map(({ id, placements }) => [
    id,
    placements.map(({ element }) => element),
  ]);
const split = (one: (op: string, elements: string[]) => Raw[]): Model =>
  Result.getOrThrow(
    applied(
      [
        ...one('place_element', ['customer', 'web-app', 'card-details']),
        ...one('unplace_element', ['payments-api', 'web-app']),
      ],
      sharedModel,
    ),
  ).model;

describe('several elements in one change', () => {
  it('are placed and unplaced as a change for each does, in the order given', () => {
    const together = split((op, element) => [
      op === 'place_element'
        ? { op, element, diagram: 'payments' }
        : { op: 'unplace_element', element, diagram: 'overview' },
    ]);
    const apart = split((op, elements) =>
      elements.map((element) =>
        op === 'place_element'
          ? { op, element, diagram: 'payments' }
          : { op: 'unplace_element', element, diagram: 'overview' },
      ),
    );
    expect(drawn(together)).not.toEqual(drawn(sharedModel));
    expect(together).toEqual(apart);
  });

  it('are refused whole where one is, by the index of the change', () => {
    expect(
      applied(
        [
          { op: 'put', record: 'metadata', owner: 'Security team' },
          {
            op: 'place_element',
            element: ['customer', 'payments-api'],
            diagram: 'payments',
          },
        ],
        sharedModel,
      ),
    ).toMatchObject({
      failure: { index: 1, lines: ['ElementAlreadyOnDiagram'] },
    });
  });

  it.each([
    [
      'a placement, which fits one element',
      { element: ['customer', 'web-app'], placement: 'auto' },
      'One placement does not fit a list of elements',
    ],
    ['an empty list', { element: [] }, 'element: Too small'],
    ['no element', {}, 'Expected an element id, or a list'],
  ])('refuses %s', (_name, fields, said) => {
    expect(
      refusal([{ op: 'place_element', diagram: 'payments', ...fields }]).join(
        ' ',
      ),
    ).toContain(said);
  });

  it('are offered by the help on both ops', () => {
    for (const topic of ['place_element', 'unplace_element'] as const) {
      expect(
        renderChangeHelp(changeHelp({ topics: [topic] })).join(),
      ).toContain('element: string|string[]');
    }
  });
});
