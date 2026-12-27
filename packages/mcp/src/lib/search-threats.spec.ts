import { editableModel } from './edit.fixtures.js';
import { elementId } from '@saerskriven/model/fixtures';
import { smallYaml } from '../fixtures.js';
import { largeModelWorkspace } from './large-model.fixtures.js';
import {
  answerOf,
  crowdedThreats,
  crowdedTree,
  everyRecordTree,
  featureCompleteWorkspace,
  refusalOf,
  sharedRecordsTree,
  treeHolding,
  twoDiagramsWorkspace,
} from './read-tools.fixtures.js';
import { dataNotInstructions } from './preface.js';
import { readNamed } from './reading.js';
import { renderThreatSearch, searchThreats } from './search-threats.js';
import { searchLimits } from './search.js';
import { threatDetail } from './threat-rows.js';
import { toolResult } from './tool-result.js';

const workspace = featureCompleteWorkspace();

const search = (args: Parameters<typeof searchThreats>[1]) =>
  answerOf(searchThreats(workspace, args));

describe('what saer_find finds among threats', () => {
  it('matches every threat of the fixture where nothing narrows it', () => {
    expect(search({ response_format: 'concise' }).counts.matched).toBe(24);
  });

  it('keeps only the severity a call names', () => {
    const found = search({ severity: 'high', response_format: 'concise' });
    expect(found.threats.map((row) => row.severity)).toEqual(
      found.threats.map(() => 'high'),
    );
  });

  it('keeps only the threats referencing the element a call names', () => {
    const [any] = search({ response_format: 'concise' }).threats;
    const element = any?.elements[0];
    const found = search({ element, response_format: 'concise' });
    expect(
      found.threats.every((row) => row.elements.some((one) => one === element)),
    ).toBe(true);
  });

  it('matches nothing rather than refusing an element id no element carries', () => {
    expect(
      search({ element: 'no-such-element', response_format: 'concise' }).counts,
    ).toEqual({ matched: 0 });
  });

  it('adds the description and the linked mitigations where detail is asked for', () => {
    const [threat] = search({
      severity: 'high',
      response_format: 'detailed',
    }).threats;
    expect(threat?.description).toBeDefined();
    expect(threat?.mitigations).toBeDefined();
  });

  it('leaves the prose and the records out of a concise row, and the flags where it raises none', () => {
    const [threat] = search({ response_format: 'concise' }).threats;
    expect(threat).not.toHaveProperty('flags');
    expect(
      Object.keys(threat ?? {}).filter((key) =>
        ['description', 'mitigations', 'assumptions'].includes(key),
      ),
    ).toEqual([]);
  });

  it('cuts a detailed listing at its limit and says the count it matched', () => {
    const found = search({ response_format: 'detailed' });
    expect({
      returned: found.threats.length,
      matched: found.counts.matched,
      next: found.counts.nextOffset,
    }).toEqual({
      returned: searchLimits.detailed,
      matched: 24,
      next: searchLimits.detailed,
    });
  });

  it('names the methodology and the category of each match in its text', () => {
    const rendered = renderThreatSearch(
      search({ severity: 'high', response_format: 'concise' }),
    );
    expect(rendered.join('\n')).toContain('category STRIDE/');
  });
});

describe('a threat that applies to the model as a whole', () => {
  const found = answerOf(
    searchThreats(twoDiagramsWorkspace(), { response_format: 'concise' }),
  );
  const applying = found.threats.filter((row) => row.appliesToModel);

  it('says so in its row, beside the elements it also attaches to, and no other row speaks of it', () => {
    expect(applying.map((row) => [row.number, row.elements.length])).toEqual([
      [4, 2],
    ]);
    expect(found.threats.filter((row) => 'appliesToModel' in row)).toEqual(
      applying,
    );
  });

  it('says so in the text of its row and of no other', () => {
    const said = renderThreatSearch(found).filter((line) =>
      line.includes('applies to the model'),
    );
    const statusLines = renderThreatSearch(found).filter((line) =>
      line.trimStart().startsWith('status '),
    );

    expect(said).toHaveLength(1);
    expect(statusLines.indexOf(said[0] ?? '')).toBe(
      found.threats.findIndex((row) => row.appliesToModel),
    );
  });
});

describe('the category and diagram a threat search keeps', () => {
  const tampering = search({
    category: 'STRIDE/tampering',
    response_format: 'concise',
  });

  it('keeps only the category a call names, as a result names it', () => {
    expect(tampering.counts.matched).toBeGreaterThan(0);
    expect(tampering.threats.map((row) => row.category)).toEqual(
      tampering.threats.map(() => 'STRIDE/tampering'),
    );
  });

  it('compares a category without case', () => {
    expect(
      search({ category: 'stride/TAMPERING', response_format: 'concise' })
        .threats,
    ).toEqual(tampering.threats);
  });

  it('keeps a custom category by its own methodology name', () => {
    expect(
      answerOf(
        searchThreats(everyRecordTree(), {
          category: 'House/process gap',
          response_format: 'concise',
        }),
      ).threats.map(({ id }) => id),
    ).toEqual(['threat-house-rule']);
  });

  it('keeps the threats referencing an element of the diagram a call names, by id or title', () => {
    const byTitle = search({ diagram: 'Records', response_format: 'concise' });
    expect(byTitle.counts.matched).toBe(9);
    expect(
      search({ diagram: '1', response_format: 'concise' }).threats,
    ).toEqual(byTitle.threats);
  });

  it('leaves out a threat attached to no element', () => {
    expect(
      answerOf(
        searchThreats(everyRecordTree(), {
          diagram: 'diagram-main',
          response_format: 'concise',
        }),
      ).threats.map(({ id }) => id),
    ).toEqual(['threat-tamper-order']);
  });

  it('refuses a diagram the model does not hold', () => {
    expect(
      refusalOf(
        searchThreats(workspace, {
          diagram: 'Nothing',
          response_format: 'concise',
        }),
      )[0],
    ).toContain('holds no diagram named "Nothing"');
  });
});

describe('a Threat Dragon threat found by the text of its mitigation', () => {
  const outcome = searchThreats(workspace, {
    query: 'two hosts',
    response_format: 'detailed',
  });
  const found = answerOf(outcome);
  const [row] = found.threats;

  it('is the one threat whose text says it', () => {
    expect(found.threats.map((threat) => threat.number)).toEqual([10]);
  });

  it('carries that text as the mitigation record the read made of it', () => {
    expect(
      row?.mitigations?.map(({ id, status, threats, prose }) => ({
        id,
        status,
        threats,
        mentions: prose.includes('two hosts'),
      })),
    ).toEqual([
      {
        id: `${row?.id ?? ''}-mitigation`,
        status: 'implemented',
        threats: [row?.id],
        mentions: true,
      },
    ]);
  });

  it('opens its text result with the line saying it is data', () => {
    const [content] = toolResult(outcome, renderThreatSearch).content;
    expect(
      content?.type === 'text' ? content.text.split('\n')[0] : undefined,
    ).toBe(dataNotInstructions);
  });
});

describe('a threat found by its id or the text of an assumption it rests on', () => {
  const [threat] = editableModel.threats;
  const [assumption] = editableModel.assumptions;

  it.each([
    ['its id', threat.id.toUpperCase()],
    ['the text of a linked assumption', assumption.prose],
  ])('matches through %s', (_, query) => {
    expect(
      answerOf(
        searchThreats(everyRecordTree(), { query, response_format: 'concise' }),
      ).threats.map(({ id }) => id),
    ).toEqual([threat.id]);
  });
});

describe('a version 1 threat found by the mitigation text its file held', () => {
  const found = answerOf(
    searchThreats(
      treeHolding(
        smallYaml
          .replace('title: Small', 'title: Held text')
          .replace('status: open', 'status: mitigated')
          .replace("mitigation: ''", 'mitigation: Pin the certificate.'),
      ),
      { query: 'pin the certificate', response_format: 'detailed' },
    ),
  );
  const [row] = found.threats;

  it('matches through the record the read made of that text', () => {
    expect(found.threats.map(({ id }) => id)).toEqual(['threat-1']);
    expect(
      row?.mitigations?.map(({ id, status, prose }) => ({ id, status, prose })),
    ).toEqual([
      {
        id: 'threat-1-mitigation',
        status: 'implemented',
        prose: 'Pin the certificate.',
      },
    ]);
  });

  it('carries no mitigation prose on the threat itself', () => {
    expect(row).not.toHaveProperty('mitigation');
  });
});

describe('a detailed row of a threat with no description', () => {
  it('leaves the description out', () => {
    const [threat] = editableModel.threats;
    expect(threat && threatDetail(threat, editableModel).description).toBe(
      threat?.description,
    );
    expect(
      threat && threatDetail({ ...threat, description: '' }, editableModel),
    ).not.toHaveProperty('description');
  });
});

describe('a detailed row of a threat carrying both record kinds', () => {
  const found = answerOf(
    searchThreats(everyRecordTree(), {
      query: 'tampering',
      response_format: 'detailed',
    }),
  );
  const [row] = found.threats;

  it('carries the mitigation and assumption records linked to it', () => {
    expect({
      mitigations: row?.mitigations?.map(({ id }) => id),
      assumptions: row?.assumptions?.map(({ id }) => id),
    }).toEqual({
      mitigations: ['mitigation-tls'],
      assumptions: ['assumption-managed-db'],
    });
  });

  it('names its flags and both records in its text', () => {
    const rendered = renderThreatSearch(found);
    expect(rendered).toEqual(
      expect.arrayContaining([
        '    flags: none',
        expect.stringMatching(
          /^ {4}mitigation "mitigation-tls" \(proposed\): /u,
        ),
        expect.stringMatching(
          /^ {4}assumption "assumption-managed-db" \(valid\): /u,
        ),
      ]),
    );
  });
});

describe('a page of detailed threats that share records', () => {
  const shared = sharedRecordsTree();

  const page = (offset?: number) =>
    answerOf(searchThreats(shared, { offset, response_format: 'detailed' }));

  const recordsOf = ({ threats }: ReturnType<typeof page>) =>
    threats.map((row) => ({
      mitigations: row.mitigations?.map(({ id }) => id),
      mitigationsAbove: row.mitigationsAbove,
      assumptions: row.assumptions?.map(({ id }) => id),
      assumptionsAbove: row.assumptionsAbove,
    }));

  it('gives a record in full once, and names it by id on every later row', () => {
    expect(recordsOf(page())).toEqual([
      { mitigations: ['shared'], assumptions: ['shared'] },
      { mitigationsAbove: ['shared'], assumptionsAbove: ['shared'] },
      {
        mitigations: ['own-mitigation'],
        mitigationsAbove: ['shared'],
        assumptionsAbove: ['shared'],
      },
    ]);
  });

  it('gives the record in full again on a page of its own', () => {
    expect(recordsOf(page(2))).toEqual([
      { mitigations: ['shared', 'own-mitigation'], assumptions: ['shared'] },
    ]);
  });

  it('keeps an assumption in full whose id a mitigation above it has', () => {
    const records = page().threats.flatMap((row) => row.assumptions ?? []);
    expect(records.map(({ id }) => id)).toEqual(['shared']);
  });

  it('says in its text which records stand above', () => {
    expect(
      renderThreatSearch(page()).filter((line) => line.includes('above')),
    ).toEqual([
      '    mitigations given in full above: "shared"',
      '    assumptions given in full above: "shared"',
      '    mitigations given in full above: "shared"',
      '    assumptions given in full above: "shared"',
    ]);
  });
});

describe('a threat under a methodology of its own', () => {
  const rich = everyRecordTree();

  const found = answerOf(
    searchThreats(rich, {
      status: 'accepted-risk',
      response_format: 'detailed',
    }),
  );

  it('keeps only the status a call names', () => {
    expect(found.threats.map((row) => row.status)).toEqual(['accepted-risk']);
  });

  it('names the methodology the model gave it rather than a label', () => {
    expect(renderThreatSearch(found).join('\n')).toContain(
      'category House/process gap',
    );
  });

  it('leaves the prose lines out where the record carries none', () => {
    const rendered = renderThreatSearch(found).join('\n');
    expect(rendered).not.toContain('description:');
    expect(rendered).not.toContain('mitigation:');
  });
});

describe('a concise listing past its limit', () => {
  const crowded = answerOf(
    searchThreats(crowdedTree(), { response_format: 'concise' }),
  );

  it('carries the concise limit and says what it matched', () => {
    expect({
      returned: crowded.threats.length,
      matched: crowded.counts.matched,
      next: crowded.counts.nextOffset,
    }).toEqual({
      returned: searchLimits.concise,
      matched: crowdedThreats,
      next: searchLimits.concise,
    });
  });

  it('offers a narrower query and not the form it is already in', () => {
    const steering = renderThreatSearch(crowded).join('\n');
    expect(steering).toContain('Narrow it with `status`');
    expect(steering).not.toContain('concise form');
  });

  it('carries the rest of the listing from the offset it names', () => {
    const next = answerOf(
      searchThreats(crowdedTree(), {
        response_format: 'concise',
        offset: crowded.counts.nextOffset,
      }),
    );
    expect(
      [...crowded.threats, ...next.threats].map(({ number }) => number),
    ).toEqual(
      Array.from({ length: crowdedThreats }, (unused, index) => index + 1),
    );
    expect(next.counts.nextOffset).toBeUndefined();
  });

  it('offers the concise form to a detailed listing that was cut', () => {
    expect(
      renderThreatSearch(
        answerOf(searchThreats(crowdedTree(), { response_format: 'detailed' })),
      ).join('\n'),
    ).toContain('or ask for the concise form');
  });
});

describe('a threat search by structure', () => {
  const own = largeModelWorkspace(1);
  const model = answerOf(readNamed(own, undefined)).model;
  const numbers = (
    args: Omit<Parameters<typeof searchThreats>[1], 'response_format'>,
  ) =>
    answerOf(
      searchThreats(own, { response_format: 'concise', ...args }),
    ).threats.map(({ number }) => number);
  const referencing = (ids: readonly string[]) =>
    model.threats
      .filter((threat) => threat.elements.some((id) => ids.includes(id)))
      .map(({ number }) => number);

  it('keeps the threats on any of several exact elements', () => {
    expect(
      numbers({ elements: [elementId('el-main-s0'), elementId('el-read-s0')] }),
    ).toEqual(referencing(['el-main-s0', 'el-read-s0']));
  });

  it('keeps the threats on what a trust boundary holds', () => {
    const held = numbers({ within: elementId('tb-desktop-s0') });
    expect(held.length).toBeGreaterThan(0);
    expect(held).toEqual(referencing(['el-main-s0']));
  });

  it('matches nothing for an id that is no trust boundary', () => {
    expect(numbers({ within: elementId('el-main-s0') })).toEqual([]);
  });
});
