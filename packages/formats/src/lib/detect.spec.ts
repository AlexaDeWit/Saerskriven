import { Result } from 'effect';
import { ReadFailure } from './codec.js';
import { readFailureIssues } from './codec.fixtures.js';
import { adversarialText, corpusTexts } from './corpus.fixtures.js';
import {
  DetectionFailure,
  formatNameSchema,
  keptByWriteBack,
  readAnyFormat,
  retainedSource,
  unreadByThisVersion,
  writeThrough,
  type DetectedRead,
} from './detect.js';
import { hasDiverged, type Divergence } from './divergence.js';
import { equivalent } from './equivalence.js';
import { isRecord } from './records.js';
import {
  featureCompleteV3Yaml,
  featureCompleteYaml,
  minimalYamlV1,
  nativeFixtures,
  oneThreatYamlV1,
} from './saerskriven-yaml.fixtures.js';
import { saerskrivenYamlCodec } from './saerskriven-yaml.js';
import { saerskrivenYamlVersionsSchema } from './saerskriven-yaml-migration.js';
import { readSaerskrivenYaml } from './saerskriven-yaml-read.js';
import { readLimits } from './read-limits.js';
import { featureCompleteText } from './threat-dragon.fixtures.js';
import { threatDragonCodec } from './threat-dragon.js';

const branchingCycle = adversarialText('branching-cycle.yaml');

const nativeMinimalVersion2 = minimalYamlV1.replace(
  'formatVersion: 1',
  'formatVersion: 2',
);

const laterFormatVersion = minimalYamlV1.replace(
  'formatVersion: 1',
  'formatVersion: 4',
);

const danglingReference = oneThreatYamlV1.replace(
  '      - element-1',
  '      - element-9',
);

const threatDragonMinimal =
  '{"version":"2.6.2","summary":{"title":"Minimal"},"detail":{"diagrams":[]}}';

const laterMajor = threatDragonMinimal.replace('2.6.2', '3.0.0');

const refusedCell =
  '{"version":"2.6.2","summary":{"title":"Refused"},"detail":{"diagrams":[{"id":0,"title":"Level 0","diagramType":"STRIDE","cells":[{"id":"a","shape":"process","position":{"x":0,"y":0},"size":{"width":10,"height":10},"data":{"type":"tm.Process"}}]}]}}';

const nativeAsJson = JSON.stringify(
  Result.getOrThrow(saerskrivenYamlCodec.read(featureCompleteYaml)).source,
);

const unclaimed: readonly { name: string; text: string }[] = [
  { name: 'prose', text: 'Notes towards a threat model. Nothing formal yet.' },
  { name: 'nothing at all', text: '' },
  { name: 'a JSON object with none of the root keys', text: '{"hello":"you"}' },
  { name: 'a YAML mapping with no formatVersion', text: 'metadata:\n  a: b\n' },
  {
    name: 'another tool stamping a version inside major 2',
    text: '{"version":"2.0","name":"some other tool"}',
  },
  {
    name: 'a version inside major 2 and a summary, but no detail',
    text: '{"version":"2.0","summary":{"title":"Some other tool"}}',
  },
  {
    name: 'a version 2.6.2 document with a detail, but no summary',
    text: '{"version":"2.6.2","detail":{"diagrams":[]}}',
  },
];

const opened = (text: string): DetectedRead =>
  Result.getOrThrow(readAnyFormat(text));

const outcome = (text: string) => Result.merge(readAnyFormat(text));

const refusalOf = (text: string): ReadFailure => {
  const failure = Result.getOrThrow(Result.flip(readAnyFormat(text)));
  if (DetectionFailure.$is('NoFormatClaimed')(failure)) {
    throw new Error(`No format claimed the text: ${failure.tried.join(', ')}`);
  }
  return failure;
};

const issuePaths = (failure: ReadFailure): readonly string[] =>
  readFailureIssues(failure).map((issue) => issue.path.join('.'));

function writtenAsSaerskrivenYaml(answer: DetectedRead): string {
  if (answer.format === 'threat-dragon') {
    return saerskrivenYamlCodec.write(
      answer.model,
      // @ts-expect-error a Threat Dragon document is no Saerskriven YAML document
      answer.source,
    ).output;
  }
  return answer.codec.write(answer.model, answer.source).output;
}

function rewritten(answer: DetectedRead): {
  readonly stamp: string | number;
  readonly output: string;
} {
  if (answer.format === 'threat-dragon') {
    return {
      stamp: answer.source.version,
      output: answer.codec.write(answer.model, answer.source).output,
    };
  }
  return {
    stamp: answer.source.formatVersion,
    output: answer.codec.write(answer.model, answer.source).output,
  };
}

describe('opening a text without being told its format', () => {
  it.each(nativeFixtures)('reads the $name as Saerskriven YAML', ({ text }) => {
    const answer = opened(text);
    expect(answer.format).toBe('saerskriven-yaml');
    expect(answer.codec).toBe(saerskrivenYamlCodec);
  });

  it.each([
    ...corpusTexts,
    { name: 'the feature-complete file', text: featureCompleteText },
  ])('reads $name as Threat Dragon', ({ text }) => {
    const answer = opened(text);
    expect(answer.format).toBe('threat-dragon');
    expect(answer.codec).toBe(threatDragonCodec);
  });

  it('reads a Saerskriven model saved as JSON as Saerskriven YAML', () => {
    expect(opened(nativeAsJson).format).toBe('saerskriven-yaml');
  });

  it('hands back everything the codec that answered produced', () => {
    const answer = opened(featureCompleteYaml);
    expect(answer.model).toEqual(
      Result.getOrThrow(readSaerskrivenYaml(featureCompleteYaml)).model,
    );
    expect(answer.divergences).toEqual([]);
  });
});

describe('a file of one format offered to the other codec', () => {
  it('is not JSON, so the Threat Dragon codec refuses the native file', () => {
    const reading = threatDragonCodec.read(featureCompleteYaml);
    expect(Result.isFailure(reading)).toBe(true);
    expect(Result.merge(reading)).toMatchObject({ _tag: 'MalformedText' });
  });

  it('is JSON all the same, so the Threat Dragon codec refuses it by key', () => {
    const refused = Result.getOrThrow(
      Result.flip(threatDragonCodec.read(nativeAsJson)),
    );
    expect(refused).toMatchObject({ _tag: 'InvalidWireDocument' });
    expect(issuePaths(refused)).toEqual(['version', 'summary', 'detail']);
  });

  it('is YAML, so the Saerskriven codec refuses a Threat Dragon file at its stamp', () => {
    const refused = Result.getOrThrow(
      Result.flip(saerskrivenYamlCodec.read(featureCompleteText)),
    );
    expect(refused).toMatchObject({ _tag: 'InvalidWireDocument' });
    expect(issuePaths(refused)).toContain('formatVersion');
  });
});

describe('a text no codec claims', () => {
  it.each(unclaimed)('names every format tried for $name', ({ text }) => {
    expect(outcome(text)).toEqual(
      DetectionFailure.NoFormatClaimed({
        tried: ['threat-dragon', 'saerskriven-yaml'],
      }),
    );
  });
});

const conflicted = (text: string, at: number, end = '\n'): string => {
  const all = text.split('\n');
  return [
    ...all.slice(0, at - 1),
    '<<<<<<< HEAD',
    all[at - 1],
    '=======',
    all[at - 1],
    '>>>>>>> theirs',
    ...all.slice(at),
  ].join(end);
};

describe('a text meant for a format that does not parse', () => {
  const lines = featureCompleteYaml.split('\n');

  it.each([
    {
      name: 'a Saerskriven file with a badly indented line',
      text: [...lines.slice(0, 9), ' : - x', ...lines.slice(9)].join('\n'),
      place: 'at line 10,',
    },
    {
      name: 'a Saerskriven file that starts with a byte order mark',
      text: `\uFEFF${[...lines.slice(0, 9), ' : - x', ...lines.slice(9)].join('\n')}`,
      place: 'at line 10,',
    },
    {
      name: 'a Threat Dragon file with a comma too many',
      text: '{\n  "version": "2.6.2",,\n  "summary": {}\n}',
      place: 'at line 2, column 22',
    },
    {
      name: 'a Threat Dragon file with a comma after the last member',
      text: '{\n  "version": "2.6.2",\n  "summary": {},\n}',
      place: 'at line 4, column 1',
    },
    {
      name: 'a Threat Dragon file cut short',
      text: '{\n  "version": "2.6.2",\n  "summary": {',
      place: 'at line 3, column 15',
    },
    {
      name: 'a Threat Dragon file with names in single quotes',
      text: "{\n  'version': '2.6.2',\n  'summary': {}\n}",
      place: 'at line 2, column 3',
    },
    {
      name: 'a TM-BOM file that names a local copy of its schema',
      text: '{\n  "$schema": "./threat-model.schema.json",\n  "scope": {,\n}',
      place: 'at line 3, column 13',
    },
    {
      name: 'a TM-BOM file with a comma missing before its schema',
      text: '{\n  "version": "1"\n  "$schema": "./threat-model.schema.json"\n}',
      place: 'at line 3, column 3',
    },
    {
      name: 'a TM-BOM file in YAML',
      text: '$schema: ./threat-model.schema.json\nscope: [\nname: x\n',
      place: 'at line 3,',
    },
    {
      name: 'an OTM file with a bracket left open',
      text: 'otmVersion: 0.2.0\nproject: [\nname: x\n',
      place: 'at line 3,',
    },
  ])('names the line of $name', ({ text, place }) => {
    const refused = refusalOf(text);
    assert(ReadFailure.$is('MalformedText')(refused));
    expect(refused.message).toContain(place);
    expect(refused.message).not.toContain('\n');
    expect(refused.conflict).toBeUndefined();
  });

  const json = JSON.stringify(
    { version: '2.6.2', summary: { title: 'x' }, detail: { tags: ['a', 'b'] } },
    undefined,
    2,
  );
  const tag = json.split('\n').indexOf('      "a",') + 1;

  it.each([
    { name: 'a YAML file', text: conflicted(featureCompleteYaml, 6), line: 6 },
    {
      name: 'a file with CRLF line ends',
      text: conflicted(featureCompleteYaml, 6, '\r\n'),
      line: 6,
    },
    {
      name: 'a JSON list whose markers YAML reads as text',
      text: conflicted(json, tag),
      line: tag,
    },
    {
      name: 'an OTM list whose markers YAML reads as text',
      text: conflicted(
        JSON.stringify({ otmVersion: '0.2.0', tags: ['a', 'b'] }, undefined, 2),
        4,
      ),
      line: 4,
    },
    {
      name: 'a TM-BOM file at the line that names its schema',
      text: conflicted(
        '{\n  "$schema": "./threat-model.schema.json",\n  "version": "1"\n}',
        2,
      ),
      line: 2,
    },
    {
      name: 'a file from its first line, after a byte order mark',
      text: `\uFEFF${conflicted(featureCompleteYaml, 1)}`,
      line: 1,
    },
    {
      name: 'a JSON file from its first line',
      text: conflicted(JSON.stringify(JSON.parse(json)), 1),
      line: 1,
    },
  ])('says where a merge conflict was left in $name', ({ text, line }) => {
    expect(refusalOf(text)).toMatchObject({
      _tag: 'MalformedText',
      conflict: line,
    });
  });

  it.each([
    'notes: [\n<<<<<<< HEAD\n{',
    '{ "name": "a package", "version": "2.0.0",, }',
    '{ name: a YAML mapping }',
    '{ "$schema": "https://json.schemastore.org/package", "name": , }',
  ])('claims no text that names no format: %j', (text) => {
    expect(outcome(text)).toMatchObject({ _tag: 'NoFormatClaimed' });
  });
});

describe('a text past a read limit', () => {
  it('answers with the bound rather than with what detection tried', () => {
    expect(outcome(branchingCycle)).toMatchObject({
      _tag: 'ExceededReadLimit',
      limit: 'maxAliasCount',
    });
  });

  it('stops at the first codec to meet it, offering the text to no other', () => {
    expect(outcome('a'.repeat(readLimits.maxTextBytes + 1))).toMatchObject({
      _tag: 'ExceededReadLimit',
      limit: 'maxTextBytes',
    });
  });
});

describe('a file a codec claimed and then refused', () => {
  it.each([
    {
      name: 'version 1',
      text: danglingReference.replace('    mitigation: ""\n', ''),
      path: 'threats.0.mitigation',
    },
    {
      name: 'version 2',
      text: danglingReference
        .replace('formatVersion: 1', 'formatVersion: 2')
        .replace('    mitigation: ""\n', '')
        .replace('    number: 1', '    number: first'),
      path: 'threats.0.number',
    },
  ])(
    'refuses a Saerskriven $name file broken below formatVersion with a path into the file',
    ({ text, path }) => {
      const failure = refusalOf(text);
      expect(failure).toMatchObject({ _tag: 'InvalidWireDocument' });
      expect(issuePaths(failure)).toContain(path);
    },
  );

  it('reports a dangling reference as the Saerskriven mapping refusing it', () => {
    const failure = refusalOf(danglingReference);
    expect(failure).toMatchObject({ _tag: 'InvalidModel' });
    expect(issuePaths(failure)).toContain('threats.0.elements.0');
  });

  it('reports a cell the wire schema refuses with a path into the file', () => {
    const failure = refusalOf(refusedCell);
    expect(failure).toMatchObject({ _tag: 'InvalidWireDocument' });
    expect(issuePaths(failure)).toContain('detail.diagrams.0.cells.0.id');
  });
});

describe('a file whose wire schema threw', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    {
      format: 'Threat Dragon',
      schema: threatDragonCodec.wire,
      text: threatDragonMinimal,
    },
    {
      format: 'Saerskriven YAML',
      schema: saerskrivenYamlVersionsSchema,
      text: minimalYamlV1,
    },
  ])(
    'answers a $format file with the defect and its reason rather than a claim by nobody',
    ({ schema, text }) => {
      vi.spyOn(schema, 'safeParse').mockImplementation(() => {
        throw new TypeError('the schema gave out');
      });

      expect(outcome(text)).toEqual(
        ReadFailure.InvalidWireDocument({
          issues: [
            {
              path: [],
              detail: {
                code: 'schema-threw',
                parameters: { reason: 'TypeError: the schema gave out' },
              },
            },
          ],
        }),
      );
    },
  );
});

describe('a file from a release neither codec models', () => {
  it('opens the smallest file of each release they do model', () => {
    expect(opened(threatDragonMinimal).format).toBe('threat-dragon');
    expect(opened(minimalYamlV1).format).toBe('saerskriven-yaml');
    expect(opened(nativeMinimalVersion2).format).toBe('saerskriven-yaml');
  });

  it('claims no Threat Dragon file from a major above 2', () => {
    expect(outcome(laterMajor)).toEqual(
      DetectionFailure.NoFormatClaimed({ tried: formatNameSchema.options }),
    );
  });

  it('names the version each native file states', () => {
    expect(
      [minimalYamlV1, nativeMinimalVersion2, featureCompleteV3Yaml].map(
        (text) => {
          const read = opened(text);
          return read.format === 'saerskriven-yaml'
            ? read.statedVersion
            : read.format;
        },
      ),
    ).toEqual([1, 2, 3]);
  });

  it('refuses a Saerskriven file stamped above 3 as one a later release wrote', () => {
    expect(outcome(laterFormatVersion)).toEqual(
      ReadFailure.LaterFormatVersion({ stated: 4, read: [1, 2, 3] }),
    );
  });

  it.each([
    { stamp: 'missing', text: minimalYamlV1.replace('formatVersion: 1\n', '') },
    {
      stamp: '0',
      text: minimalYamlV1.replace('formatVersion: 1', 'formatVersion: 0'),
    },
    {
      stamp: '2.5',
      text: minimalYamlV1.replace('formatVersion: 1', 'formatVersion: 2.5'),
    },
    {
      stamp: 'the text "4"',
      text: minimalYamlV1.replace('formatVersion: 1', 'formatVersion: "4"'),
    },
  ])('claims no text whose formatVersion is $stamp', ({ text }) => {
    expect(outcome(text)).toEqual(
      DetectionFailure.NoFormatClaimed({ tried: formatNameSchema.options }),
    );
  });
});

describe('the codec the result carries', () => {
  it.each([
    {
      name: 'the Threat Dragon file',
      text: featureCompleteText,
      stamp: '2.6.2',
    },
    { name: 'the native file', text: featureCompleteYaml, stamp: 3 },
  ])('writes $name back as the format that answered', ({ text, stamp }) => {
    const answer = opened(text);
    const written = rewritten(answer);
    expect(written.stamp).toBe(stamp);
    const again = opened(written.output);
    expect(again.format).toBe(answer.format);
    expect(again.model).toEqual(answer.model);
  });

  it('refuses at compile time what nothing refuses at run time', () => {
    expect(
      opened(writtenAsSaerskrivenYaml(opened(featureCompleteText))).format,
    ).toBe('saerskriven-yaml');
  });
});

describe('writeThrough', () => {
  const model = opened(featureCompleteYaml).model;

  it('writes the format the source names', () => {
    expect(writeThrough(model, { format: 'saerskriven-yaml' }).output).toBe(
      saerskrivenYamlCodec.write(model).output,
    );
    expect(writeThrough(model, { format: 'threat-dragon' }).output).toBe(
      threatDragonCodec.write(model).output,
    );
  });

  it('merges onto the document the source carries rather than projecting', () => {
    const answer = opened(featureCompleteText);
    expect(writeThrough(answer.model, retainedSource(answer)).output).not.toBe(
      threatDragonCodec.write(answer.model).output,
    );
  });

  it('reports what a format with no place for the model could not hold', () => {
    expect(
      hasDiverged(
        writeThrough(model, { format: 'saerskriven-yaml' }).divergences,
      ),
    ).toBe(false);
    expect(
      hasDiverged(writeThrough(model, { format: 'threat-dragon' }).divergences),
    ).toBe(true);
  });
});

describe('retainedSource', () => {
  it.each([
    { name: 'the native file', text: featureCompleteYaml },
    { name: 'the Threat Dragon file', text: featureCompleteText },
  ])(
    'keeps $name under the format that read it, and writes back what that codec wrote',
    ({ text }) => {
      const answer = opened(text);
      const retained = retainedSource(answer);
      expect(retained.format).toBe(answer.format);
      expect(writeThrough(answer.model, retained).output).toBe(
        rewritten(answer).output,
      );
    },
  );
});

const unmappedThreat = JSON.stringify(
  JSON.parse(featureCompleteText, (_key, value: unknown) =>
    isRecord(value) && value['id'] === 'threat-spoofing'
      ? {
          ...value,
          status: 'Investigating',
          severity: 'Extreme',
          type: 'Gremlins',
        }
      : value,
  ),
);

describe('keptByWriteBack', () => {
  it('reads every narrowing Threat Dragon reports from a threat with unmapped values beside the card', () => {
    expect(
      new Set(
        opened(unmappedThreat)
          .divergences.filter(({ reason }) => reason === 'narrowed')
          .map(({ detail }) => detail.code),
      ),
    ).toEqual(
      new Set([
        'threat-status-unmapped',
        'threat-severity-unmapped',
        'threat-category-unmapped',
        'threat-category-eop-suit',
      ]),
    );
  });

  it.each([
    { name: 'Threat Dragon', text: featureCompleteText },
    {
      name: 'Threat Dragon with an unmapped status, severity and type',
      text: unmappedThreat,
    },
    {
      name: 'Saerskriven YAML with an accent no release knows',
      text: featureCompleteYaml.replace('accent: s1', 'accent: s9'),
    },
  ])(
    'says of each value a $name read narrowed whether the file written back narrows it again',
    ({ text }) => {
      const answer = opened(text);
      const again = opened(
        writeThrough(answer.model, retainedSource(answer)).output,
      );
      const narrowed = answer.divergences.filter(
        ({ reason }) => reason === 'narrowed',
      );

      expect(narrowed.length).toBeGreaterThan(0);
      expect(
        narrowed.map((divergence) =>
          keptByWriteBack(answer.format, divergence),
        ),
      ).toEqual(
        narrowed.map((divergence) =>
          again.divergences.some((reread) => equivalent(reread, divergence)),
        ),
      );
    },
  );

  it('keeps no key a read left undeclared, whatever the format', () => {
    const undeclared: Divergence = {
      subject: { kind: 'model' },
      detail: { code: 'key-undeclared', parameters: { path: 'notes' } },
      reason: 'undeclared',
    };

    expect(
      formatNameSchema.options.some((format) =>
        keptByWriteBack(format, undeclared),
      ),
    ).toBe(false);
  });
});

describe('unreadByThisVersion', () => {
  it('holds for an undeclared key and an unknown accent', () => {
    const named: readonly Divergence[] = [
      {
        subject: { kind: 'model' },
        detail: { code: 'key-undeclared', parameters: { path: 'notes' } },
        reason: 'undeclared',
      },
      {
        subject: { kind: 'model' },
        detail: { code: 'accent-unknown', parameters: { accent: 'x9' } },
        reason: 'narrowed',
      },
    ];
    expect(named.map(unreadByThisVersion)).toEqual([true, true]);
  });
});
