import {
  capabilitiesOf,
  featureText,
  featuresNotKept,
} from '@saerskriven/formats';
import { pastBoundYaml, unclaimedYaml } from '@saerskriven/mcp/fixtures';
import { committedText, testDataPath } from '@saerskriven/model/fixtures';
import { join } from 'node:path';
import {
  brokenDocumentYaml,
  danglingReferenceYaml,
  elementLinkedAssumptionYaml,
  fixtureFile,
  scratchDirectory,
  threatDragonNotKeptLine,
  undeclaredKeyYaml,
} from './cli.fixtures.js';
import { validate } from './validate.js';

const directory = scratchDirectory('validate');

const validated = (name: string, text: string) =>
  validate(fixtureFile(directory, name, text));

describe('validate', () => {
  it.each([
    {
      named: 'reads a Threat Dragon file and counts what the model holds',
      read: () => validate(testDataPath('threat-dragon/feature-complete.json')),
      expected: {
        code: 0,
        out:
          'threat-dragon: 2 diagrams, 13 elements, 24 threats\n' +
          threatDragonNotKeptLine,
        err:
          'warning: the file and the model do not correspond exactly.\n' +
          'threat "threat-card": the Elevation of Privilege card, of which the model holds the suit alone (reduced to fit the format)\n',
      },
    },
    {
      named:
        'reads a native file of two diagrams and counts what the model holds',
      read: () => validate(testDataPath('saerskriven/feature-complete.yaml')),
      expected: {
        code: 0,
        out: 'saerskriven-yaml (saves as version 2): 2 diagrams, 12 elements, 31 threats\n',
        err: '',
      },
    },
    {
      named:
        'reads a native file sharing elements and names the version it saves as',
      read: () => validate(testDataPath('saerskriven/shared-elements-v3.yaml')),
      expected: {
        code: 0,
        out: 'saerskriven-yaml (saves as version 3): 2 diagrams, 11 elements, 2 threats\n',
        err: '',
      },
    },
    {
      named: 'warns about what a read dropped, and still succeeds',
      read: () => validated('undeclared.yaml', undeclaredKeyYaml),
      expected: {
        code: 0,
        out: 'saerskriven-yaml (saves as version 2): 0 diagrams, 0 elements, 1 threat\n',
        err:
          'warning: the file and the model do not correspond exactly.\n' +
          'model: the key nonsense (this version of saer cannot keep it, and rewriting the file refuses to drop it unless told to)\n',
      },
    },
  ])('$named', ({ read, expected }) => {
    expect(read()).toEqual(expected);
  });

  it('names every feature Threat Dragon does not keep under the full report', () => {
    const { out } = validate(
      testDataPath('threat-dragon/feature-complete.json'),
      { report: 'full' },
    );
    const [, notKept, ...features] = String(out).trimEnd().split('\n');
    expect(notKept).toEqual(
      'threat-dragon keeps less than Saerskriven YAML, and saer convert --to saerskriven-yaml keeps everything. It does not keep as designed:',
    );
    expect(features).toEqual(
      featuresNotKept(capabilitiesOf('threat-dragon')).map(
        (feature) => `- ${featureText(feature)}`,
      ),
    );
  });

  it('groups what a read changed by kind, and lists each under the full report', () => {
    const file = fixtureFile(
      directory,
      'two-keys.yaml',
      undeclaredKeyYaml.replace('nonsense: true', 'nonsense: true\nmore: true'),
    );
    const [kinds, full] = (['kinds', 'full'] as const).map((report) =>
      validate(file, { report }).err.trimEnd().split('\n'),
    );
    expect(kinds).toHaveLength(3);
    expect(kinds?.at(-1)).toEqual(
      'Pass --report full to list each one with the record it is about.',
    );
    expect(full).toHaveLength(3);
    expect(full?.slice(1).map((line) => line.split(' (')[0])).toEqual([
      'model: the key nonsense',
      'model: the key more',
    ]);
  });

  it('reads a version 1 assumption with its element links, warning of nothing', () => {
    expect(validated('linked.yaml', elementLinkedAssumptionYaml)).toEqual({
      code: 0,
      out: 'saerskriven-yaml (saves as version 2): 1 diagram, 1 element, 1 threat\n',
      err: '',
    });
  });

  it('refuses a document the wire schema does not describe', () => {
    expect(validated('broken.yaml', brokenDocumentYaml)).toEqual({
      code: 1,
      out: '',
      err:
        `error: ${join(directory, 'broken.yaml')} was not read.\n` +
        'The file is not a valid document of its format:\n' +
        'metadata.title: expected a string, received a number\n',
    });
  });

  it('points into the model where a reference resolves to nothing', () => {
    expect(validated('dangling.yaml', danglingReferenceYaml)).toEqual({
      code: 1,
      out: '',
      err:
        `error: ${join(directory, 'dangling.yaml')} was not read.\n` +
        'The file is a valid document, and the model it maps to is not:\n' +
        'threats.0.elements.0 (id "threat-1"): names unknown element id "element-2"\n',
    });
  });

  it('refuses a coordinate past 1,000,000 as a file it read, naming the field and the bound', () => {
    expect(validated('past-bound.yaml', pastBoundYaml)).toEqual({
      code: 1,
      out: '',
      err:
        `error: ${join(directory, 'past-bound.yaml')} was not read.\n` +
        'The file is a valid document, and the model it maps to is not:\n' +
        'diagrams.0.elements.0.position.x (id "element-1"): expected at most 1000000\n',
    });
  });

  it('names the bound a text was past', () => {
    expect(validate(testDataPath('adversarial/deep-nesting.json'))).toEqual({
      code: 1,
      out: '',
      err:
        `error: ${testDataPath('adversarial/deep-nesting.json')} was not read.\n` +
        'The file is past a limit on what Saerskriven reads, so nothing read it.\n' +
        'maxNestingDepth: the bound is 64, the file reached 65.\n',
    });
  });

  it('refuses a native file a later release wrote, naming its version, the versions read and the upgrade', () => {
    const later = committedText('saerskriven/shared-elements-v3.yaml').replace(
      /^formatVersion: 3$/mu,
      'formatVersion: 4',
    );
    expect(validated('later.yaml', later)).toEqual({
      code: 1,
      out: '',
      err:
        `error: ${join(directory, 'later.yaml')} was not read.\n` +
        'The file is Saerskriven YAML version 4, and this release of saer reads versions 1 to 3.\n' +
        'Upgrade saer to a release that reads it.\n',
    });
  });

  it('names the formats read where none claimed the text', () => {
    const outcome = validated('unclaimed.yaml', unclaimedYaml);
    expect(outcome).toMatchObject({ code: 1, out: '' });
    expect(outcome.err).toContain(
      'in no format Saerskriven reads: Saerskriven YAML, which states a formatVersion, Threat Dragon v2 JSON, OTM or TM-BOM.',
    );
  });

  it('reports a file it cannot read as the invocation being wrong', () => {
    const path = testDataPath('absent.json');
    const outcome = validate(path);
    expect(outcome).toMatchObject({ code: 2, out: '' });
    expect(outcome.err.startsWith(`error: cannot read ${path}: `)).toBe(true);
  });
});
