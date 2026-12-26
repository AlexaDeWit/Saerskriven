import { readOrImport, renderReadFailure } from '@saerskriven/formats';
import { testDataPath } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { readFileSync } from 'node:fs';
import { unclaimedFile } from '../fixtures.js';
import {
  answerOf,
  featureCompleteFile,
  featureCompleteWorkspace,
  invalidFile,
  pastBoundFile,
  refusalOf,
  rootWorkspace,
  treeHolding,
  twoDiagramsYaml,
  unreadableTree,
} from './read-tools.fixtures.js';
import { readNamed } from './reading.js';
import { renderValidation, validate } from './validate.js';

const workspace = featureCompleteWorkspace();

const unreadable = unreadableTree();

describe('what the divergences report gives', () => {
  it('reads a Threat Dragon file as the format its content names, and says the read diverged', () => {
    const checked = answerOf(validate(workspace, {}));
    expect({
      file: checked.file,
      format: checked.format,
      diverged: checked.diverged,
    }).toEqual({
      file: featureCompleteFile,
      format: 'threat-dragon',
      diverged: true,
    });
  });

  it('lists what an import of an OTM file would report, and says only the import reads it', () => {
    const file = 'test-data/otm/example.json';
    const every = Result.getOrThrow(
      readOrImport(readFileSync(testDataPath('otm/example.json'), 'utf8')),
    ).divergences;
    const checked = answerOf(validate(rootWorkspace(), { file }));

    expect(checked).toMatchObject({ file, format: 'otm', diverged: true });
    expect(checked.divergences).toEqual(every);
    expect(renderValidation(checked)).toContain(
      'reads: only through saer_new `import`, as otm',
    );
  });

  it('refuses a TM-BOM file its import refuses, with the reason the import gives', () => {
    const file = 'test-data/tmbom/vault-invalid-zones.json';
    const reason = Result.match(
      readOrImport(
        readFileSync(testDataPath('tmbom/vault-invalid-zones.json'), 'utf8'),
      ),
      { onFailure: renderReadFailure, onSuccess: () => [] },
    );

    expect(reason.length).toBeGreaterThan(0);
    expect(refusalOf(validate(rootWorkspace(), { file }))).toEqual(
      expect.arrayContaining([...reason]),
    );
  });

  it('carries the revision handle a write has to quote back', () => {
    expect(answerOf(validate(workspace, {})).revision).toMatch(
      /^sha256:[0-9a-f]{64}$/u,
    );
  });

  it('names every format tried where no codec claims the file', () => {
    const refused = refusalOf(
      validate(unreadable, { file: unclaimedFile }),
    ).join('\n');
    expect(refused).toContain('threat-dragon');
    expect(refused).toContain('saerskriven-yaml');
  });

  it('refuses a native file a later release wrote, naming its version, the versions read and the upgrade', () => {
    const later = treeHolding(
      twoDiagramsYaml().replace(/^formatVersion: \d+$/mu, 'formatVersion: 4'),
    );
    expect(refusalOf(validate(later, {})).slice(1)).toEqual([
      'The file is Saerskriven YAML version 4, and this release of saer reads versions 1 to 3.',
      'Upgrade saer to a release that reads it.',
    ]);
  });

  it('names the version a native model saves as', () => {
    expect(
      answerOf(validate(treeHolding(twoDiagramsYaml()), {})),
    ).toMatchObject({ format: 'saerskriven-yaml', savesAsVersion: 2 });
  });

  it('refuses a claimed file with the path of the issue inside it', () => {
    const refused = refusalOf(validate(unreadable, { file: invalidFile }));
    expect(refused.join('\n')).toContain('threats.0.severity');
  });

  it('refuses a file holding a coordinate past 1,000,000, naming the field and the bound', () => {
    const refused = refusalOf(validate(unreadable, { file: pastBoundFile }));
    expect(refused).toContain(
      'diagrams.0.elements.0.position.x (id "element-1"): expected at most 1000000',
    );
  });

  it('refuses a call naming no file where the server carries no default', () => {
    const unnamed = rootWorkspace();
    const refused = refusalOf(validate(unnamed, {}));
    expect(refused).toHaveLength(2);
    expect(refused[0]).toContain(unnamed.root);
    expect(refused[1]).toContain('saer_overview');
  });
});

describe('the divergences the report lists', () => {
  const all = answerOf(readNamed(workspace, undefined)).divergences;

  it('lists every one, with counts that say so, where they fit', () => {
    const checked = answerOf(validate(workspace, {}));
    expect(checked.divergences).toEqual(all);
    expect(checked.counts).toEqual({
      matched: all.length,
      offset: 0,
      returned: all.length,
      truncated: false,
    });
  });

  it('reads on from an offset, saying how much of the list it holds', () => {
    const checked = answerOf(validate(workspace, { offset: 1 }));
    expect(checked.divergences).toEqual(all.slice(1));
    expect(checked.diverged).toBe(true);
    expect(renderValidation(checked).at(-1)).toBe(
      `divergences: ${String(all.length - 1)} of ${String(all.length)}, from offset 1.`,
    );
  });
});
