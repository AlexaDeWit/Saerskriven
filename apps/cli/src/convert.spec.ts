import {
  divergenceKinds,
  divergenceLines,
  readOrImport,
  readAnyFormat,
  readLimits,
  saerskrivenYamlCodec,
  unreadByThisVersion,
  type DetectedRead,
} from '@saerskriven/formats';
import { referencingYaml, unclaimedYaml } from '@saerskriven/mcp/fixtures';
import { repositoryRoot, testDataPath } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import {
  existsSync,
  linkSync,
  lstatSync,
  readFileSync,
  readdirSync,
  symlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  brokenDocumentYaml,
  fixtureFile,
  scratchDirectory,
  undeclaredKeyYaml,
  unknownAccentYaml,
} from './cli.fixtures.js';
import { convert, type ConvertOptions } from './convert.js';

const directory = scratchDirectory('convert');

const toYaml: ConvertOptions = { to: 'saerskriven-yaml', out: '-' };

const toThreatDragon: ConvertOptions = { to: 'threat-dragon', out: '-' };

const repositoryModel = join(
  repositoryRoot,
  'threat-modelling/saerskriven.yaml',
);

const frozenVersion1 = testDataPath('saerskriven/saerskriven-v0.3.0.yaml');

const readBack = (text: string | Uint8Array): DetectedRead =>
  Result.getOrThrow(readAnyFormat(String(text)));

const version2Of = (path: string): string =>
  saerskrivenYamlCodec.write(readBack(readFileSync(path, 'utf8')).model).output;

describe('convert', () => {
  it('writes this repository threat model back byte for byte', () => {
    expect(convert(repositoryModel, toYaml)).toEqual({
      code: 0,
      out: readFileSync(repositoryModel, 'utf8'),
      err: '',
    });
  });

  it('writes a version 1 file as the version 2 writer does, its assumptions keeping their element links, with no warning', () => {
    const outcome = convert(frozenVersion1, toYaml);
    expect(outcome).toEqual({
      code: 0,
      out: version2Of(frozenVersion1),
      err: '',
    });
    expect(String(outcome.out).startsWith('formatVersion: 2\n')).toBe(true);
    expect(String(outcome.out)).toContain('    elements:\n');
  });

  it('rewrites a version 3 file version 2 holds in place as version 2, saying nothing', () => {
    const path = fixtureFile(
      directory,
      'version-3/model.yaml',
      readFileSync(
        testDataPath('saerskriven/feature-complete-v3.yaml'),
        'utf8',
      ),
    );
    expect(convert(path, { to: 'saerskriven-yaml', out: path })).toEqual({
      code: 0,
      out: '',
      err: '',
    });
    expect(readFileSync(path, 'utf8')).toEqual(
      readFileSync(testDataPath('saerskriven/feature-complete.yaml'), 'utf8'),
    );
  });

  it('writes a file holding a shared element back as version 3 byte for byte, warning that earlier releases refuse it', () => {
    const shared = testDataPath('saerskriven/shared-elements-v3.yaml');
    expect(convert(shared, toYaml)).toEqual({
      code: 0,
      out: readFileSync(shared, 'utf8'),
      err: 'warning: written as Saerskriven YAML version 3, which a release reading only versions 1 and 2 refuses.\n',
    });
  });

  it('rewrites a file in place, leaving no temporary file beside it', () => {
    const path = fixtureFile(
      directory,
      'in-place/model.yaml',
      readFileSync(frozenVersion1, 'utf8'),
    );
    const outcome = convert(path, { to: 'saerskriven-yaml', out: path });
    expect(outcome).toMatchObject({ code: 0, out: '' });
    expect(readFileSync(path, 'utf8')).toEqual(version2Of(frozenVersion1));
    expect(readdirSync(join(directory, 'in-place'))).toEqual(['model.yaml']);
  });

  it('rewrites the file a symbolic link names, leaving the link in place', () => {
    const target = fixtureFile(
      directory,
      'linked/target.yaml',
      readFileSync(frozenVersion1, 'utf8'),
    );
    const link = join(directory, 'linked', 'link.yaml');
    symlinkSync(target, link);
    expect(convert(link, { to: 'saerskriven-yaml', out: link })).toMatchObject({
      code: 0,
      out: '',
    });
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readFileSync(target, 'utf8')).toEqual(version2Of(frozenVersion1));
  });

  it('refuses to write another format over the file it read, writing nothing', () => {
    const text = readFileSync(frozenVersion1, 'utf8');
    const path = fixtureFile(directory, 'kept/model.yaml', text);
    const outcome = convert(path, { to: 'threat-dragon', out: path });
    expect(outcome).toMatchObject({ code: 2, out: '' });
    expect(outcome.err.startsWith('error: ')).toBe(true);
    expect(readFileSync(path, 'utf8')).toEqual(text);
    expect(readdirSync(join(directory, 'kept'))).toEqual(['model.yaml']);
  });

  it('refuses to write another format over a hard link to the file it read', () => {
    const text = readFileSync(frozenVersion1, 'utf8');
    const path = fixtureFile(directory, 'hard/model.yaml', text);
    const alias = join(directory, 'hard', 'alias.json');
    linkSync(path, alias);
    expect(convert(path, { to: 'threat-dragon', out: alias })).toMatchObject({
      code: 2,
      out: '',
    });
    expect(readFileSync(path, 'utf8')).toEqual(text);
  });

  it('refuses a symbolic link to nothing as the file to write', () => {
    const link = join(directory, 'dangling.json');
    symlinkSync(join(directory, 'nowhere.json'), link);
    const outcome = convert(testDataPath('saerskriven/two-diagrams.yaml'), {
      to: 'threat-dragon',
      out: link,
    });
    expect(outcome).toMatchObject({ code: 2, out: '' });
    expect(outcome.err.startsWith('error: ')).toBe(true);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(existsSync(join(directory, 'nowhere.json'))).toBe(false);
  });

  it('refuses to write a converted document past the size Saerskriven reads', () => {
    const quotes = '"'.repeat(Math.ceil(readLimits.maxTextBytes * 0.6));
    const path = fixtureFile(
      directory,
      'large.yaml',
      referencingYaml('element-1').replace(
        "    description: ''",
        () => `    description: '${quotes}'`,
      ),
    );
    const out = join(directory, 'large.json');
    const outcome = convert(path, { to: 'threat-dragon', out });
    expect(outcome).toMatchObject({ code: 2, out: '' });
    expect(outcome.err.startsWith(`error: ${out} was not written: `)).toBe(
      true,
    );
    expect(existsSync(out)).toBe(false);
  });

  it('merges an unedited Threat Dragon file onto itself and reports nothing', () => {
    const path = join(directory, 'written.json');
    convert(testDataPath('saerskriven/two-diagrams.yaml'), {
      to: 'threat-dragon',
      out: path,
    });
    const before = readBack(readFileSync(path, 'utf8')).model;
    const outcome = convert(path, toThreatDragon);
    expect(outcome).toMatchObject({ code: 0, err: '' });
    expect(readBack(outcome.out).model).toEqual(before);
    expect(convert(path, { to: 'threat-dragon', out: path })).toEqual({
      code: 0,
      out: '',
      err: '',
    });
    expect(readBack(readFileSync(path, 'utf8')).model).toEqual(before);
  });

  it('writes a native file as Threat Dragon, reporting what that format cannot hold', () => {
    const path = testDataPath('saerskriven/feature-complete.yaml');
    const outcome = convert(path, toThreatDragon);
    expect(outcome.code).toEqual(0);
    expect(readBack(outcome.out).format).toEqual('threat-dragon');
    expect(outcome.err).toContain('warning: ');
  });

  it('converts an OTM file to a native file, reporting what the import changed', () => {
    const outcome = convert(testDataPath('otm/example.json'), toYaml);
    expect(outcome.code).toEqual(0);
    expect(readBack(outcome.out).format).toEqual('saerskriven-yaml');
    expect(outcome.err).toContain('warning: ');
  });

  it('reports a conversion by kind, and one line per entry where the full report is asked for', () => {
    const file = testDataPath('tmbom/example.json');
    const every = Result.getOrThrow(
      readOrImport(readFileSync(file, 'utf8')),
    ).divergences;
    const heading =
      'warning: the file and the model do not correspond exactly.';
    const kinds = convert(file, toYaml).err.trimEnd().split('\n');
    const full = convert(file, { ...toYaml, report: 'full' });

    expect(full.err).toBe(
      `${[heading, ...divergenceLines(every)].join('\n')}\n`,
    );
    expect(kinds).toEqual([
      heading,
      ...divergenceKinds(every, 'kinds').map(({ text }) => text),
      'Pass --report full to list each one with the record it is about.',
    ]);
    expect(kinds.length).toBeLessThan(every.length);
  });

  it('does not offer the full report where no line stands for several entries', () => {
    const file = fixtureFile(directory, 'single.yaml', undeclaredKeyYaml);

    expect(convert(file, toYaml).err).not.toContain('--report');
  });

  it('refuses a TM-BOM file its import refuses, with the import reason', () => {
    const outcome = convert(
      testDataPath('tmbom/vault-invalid-zones.json'),
      toYaml,
    );
    expect(outcome).toMatchObject({ code: 1, out: '' });
    expect(outcome.err).not.toContain('in no format');
  });

  it('names the formats read where neither a codec nor an import claims the text', () => {
    const outcome = convert(
      fixtureFile(directory, 'unclaimed.yaml', unclaimedYaml),
      toYaml,
    );
    expect(outcome).toMatchObject({ code: 1, out: '' });
    expect(outcome.err).toContain('in no format Saerskriven reads');
  });

  it('leaves a file it refuses to read untouched', () => {
    const path = fixtureFile(directory, 'broken.yaml', brokenDocumentYaml);
    expect(convert(path, { to: 'saerskriven-yaml', out: path })).toMatchObject({
      code: 1,
      out: '',
    });
    expect(readFileSync(path, 'utf8')).toEqual(brokenDocumentYaml);
  });

  it('refuses a formatVersion no release wrote, as validate does', () => {
    const path = fixtureFile(
      directory,
      'future.yaml',
      readFileSync(
        testDataPath('saerskriven/two-diagrams.yaml'),
        'utf8',
      ).replace('formatVersion: 2', 'formatVersion: 4'),
    );
    expect(convert(path, toYaml)).toMatchObject({ code: 1, out: '' });
  });

  it('refuses a file past a read bound', () => {
    expect(
      convert(testDataPath('adversarial/deep-nesting.json'), toYaml),
    ).toMatchObject({ code: 1, out: '' });
  });

  it('reports a path it cannot write as the invocation being wrong', () => {
    const outcome = convert(testDataPath('saerskriven/two-diagrams.yaml'), {
      to: 'saerskriven-yaml',
      out: join(directory, 'absent', 'model.yaml'),
    });
    expect(outcome).toMatchObject({ code: 2, out: '' });
    expect(outcome.err).toEqual(
      `error: cannot write ${join(directory, 'absent', 'model.yaml')}: it, or the folder it goes in, does not exist\n`,
    );
  });
});

const holdings = [
  {
    name: 'an undeclared key',
    text: undeclaredKeyYaml,
    named: 'the key nonsense',
  },
  {
    name: 'an unknown accent',
    text: unknownAccentYaml,
    named: 'the accent "q9"',
  },
];

const droppedOnReread = (path: string) =>
  readBack(readFileSync(path, 'utf8')).divergences.filter(unreadByThisVersion);

describe('convert, given a file holding what this version cannot read', () => {
  it.each(holdings)(
    'refuses to rewrite a file holding $name in place, naming it, and writes nothing',
    ({ name, text, named }) => {
      const file = fixtureFile(directory, `in-place/${name}.yaml`, text);
      const outcome = convert(file, { to: 'saerskriven-yaml', out: file });
      expect(outcome).toMatchObject({ code: 1, out: '' });
      expect(outcome.err).toContain(named);
      expect(outcome.err).toContain('--drop-undeclared');
      expect(readFileSync(file, 'utf8')).toEqual(text);
    },
  );

  it.each(holdings)(
    'writes a file holding $name to another path and to standard output, warning of it',
    ({ name, text, named }) => {
      const file = fixtureFile(directory, `elsewhere/${name}.yaml`, text);
      const out = join(directory, 'elsewhere', `${name}.out.yaml`);
      const written = convert(file, { to: 'saerskriven-yaml', out });
      const printed = convert(file, toYaml);
      expect(written).toMatchObject({ code: 0, out: '' });
      expect(printed.code).toEqual(0);
      expect(readBack(printed.out).format).toEqual('saerskriven-yaml');
      for (const { err } of [written, printed]) {
        expect(err).toContain('warning: ');
        expect(err).toContain(named);
      }
      expect(droppedOnReread(out)).toEqual([]);
      expect(readFileSync(file, 'utf8')).toEqual(text);
    },
  );

  it.each(holdings)(
    'rewrites a file holding $name in place without it where --drop-undeclared asks, and lists it',
    ({ name, text, named }) => {
      const file = fixtureFile(directory, `dropped/${name}.yaml`, text);
      const outcome = convert(file, {
        to: 'saerskriven-yaml',
        out: file,
        dropUndeclared: true,
      });
      const errLines = outcome.err.split('\n');
      const heading = errLines.findIndex((line) =>
        line.startsWith('warning: dropped'),
      );
      expect(outcome).toMatchObject({ code: 0, out: '' });
      expect(heading).toBeGreaterThanOrEqual(0);
      expect(errLines.filter((line) => line.includes(named))).toEqual([
        errLines[heading + 1],
      ]);
      expect(droppedOnReread(file)).toEqual([]);
    },
  );
});
