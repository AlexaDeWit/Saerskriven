import { committedText, testDataPath } from '@saerskriven/model/fixtures';
import {
  fixtureFile,
  scratchDirectory,
  undeclaredKeyYaml,
} from './cli.fixtures.js';
import { compare } from './compare.js';

const directory = scratchDirectory('compare');

const twoDiagrams = committedText('saerskriven/two-diagrams.yaml');

const original = fixtureFile(directory, 'original.yaml', twoDiagrams);

const renamed = fixtureFile(
  directory,
  'renamed.yaml',
  twoDiagrams.replace('name: Web shop', 'name: Storefront'),
);

describe('compare', () => {
  it('exits 0 and says the files agree where every shared record does', () => {
    const outcome = compare(original, original);
    expect(outcome.code).toBe(0);
    expect(outcome.out).toMatch(
      /^The two files share \d+ records, and agree on each\.\n$/,
    );
    expect(outcome.err).toBe('');
  });

  it('exits 3 and names the field and both values where a record differs', () => {
    const outcome = compare(original, renamed);
    expect(outcome.code).toBe(3);
    expect(String(outcome.out).split('\n').slice(1)).toEqual([
      'element "el-web-shop"',
      '  name',
      `    ${original}: "Web shop"`,
      `    ${renamed}: "Storefront"`,
      '',
    ]);
  });

  it('exits 1 for a file in another format, asking for a conversion', () => {
    const dragon = testDataPath('threat-dragon/feature-complete.json');
    expect(compare(original, dragon)).toEqual({
      code: 1,
      out: '',
      err: `error: ${dragon} reads as threat-dragon, and only Saerskriven YAML files are compared. Convert it first with saer convert.\n`,
    });
  });

  it('exits 1 for a file that does not read, as validate does', () => {
    expect(
      compare(original, fixtureFile(directory, 'broken.yaml', 'nope: [')).code,
    ).toBe(1);
  });

  it('warns under the name of the file whose read dropped something', () => {
    const undeclared = fixtureFile(
      directory,
      'undeclared.yaml',
      undeclaredKeyYaml,
    );
    const outcome = compare(original, undeclared);
    expect(outcome.code).toBe(0);
    expect(outcome.out).toBe(
      'The two files hold no record under the same id, so there is nothing to compare.\n',
    );
    expect(outcome.err.split('\n').slice(0, 2)).toEqual([
      `${undeclared}:`,
      'warning: the file and the model do not correspond exactly.',
    ]);
  });
});
