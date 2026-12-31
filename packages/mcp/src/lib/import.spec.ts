import {
  divergenceKinds,
  readOrImport,
  readAnyFormat,
  type Divergence,
} from '@saerskriven/formats';
import { testDataPath } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  dragonFile,
  editableTree,
  modelFile,
  otmFile,
  tmbomFile,
} from './edit.fixtures.js';
import {
  besideAsYaml,
  importArgumentsSchema,
  importIntoModel,
  renderImport,
} from './import.js';
import { changeArgumentsSchema, changeModel } from './edit.js';
import { revisionOf } from './revision.js';
import { validate, type ValidateResult } from './validate.js';
import { openWorkspace } from './workspace.js';
import { forgedPathSegment, refusalOf } from './read-tools.fixtures.js';

const converted = (root: string, file: string, target?: string) =>
  importIntoModel(
    Result.getOrThrow(openWorkspace({ root })),
    importArgumentsSchema.parse({ file, target }),
  );

const linesOf = (answer: ReturnType<typeof converted>): readonly string[] =>
  Result.match(answer, {
    onFailure: (lines) => lines,
    onSuccess: renderImport,
  });

describe('converting a foreign model', () => {
  it('writes the native format, names the format it read, carries what it could not take over, and reads as text lines', () => {
    const tree = editableTree();
    const answer = converted(tree.root, otmFile, 'converted.yaml');
    const written = readAnyFormat(
      readFileSync(join(tree.root, 'converted.yaml'), 'utf8'),
    );
    expect({
      file: Result.getOrUndefined(answer)?.file,
      format: Result.getOrUndefined(answer)?.format,
      source: Result.getOrUndefined(answer)?.source,
      written: Result.getOrUndefined(written)?.format,
    }).toEqual({
      file: 'converted.yaml',
      format: 'saerskriven-yaml',
      source: { file: otmFile, format: 'otm' },
      written: 'saerskriven-yaml',
    });
    expect(Result.getOrUndefined(answer)?.divergences.length).toBeGreaterThan(
      0,
    );
    expect(
      Result.match(answer, {
        onFailure: (lines) => lines,
        onSuccess: renderImport,
      })[0],
    ).toEqual(`converted: ${otmFile} (otm)`);
  });

  it('counts what the model it wrote holds, as an overview of that file does', () => {
    const tree = editableTree();
    const answer = converted(tree.root, otmFile, 'converted.yaml');
    const written = Result.getOrThrow(
      readAnyFormat(readFileSync(join(tree.root, 'converted.yaml'), 'utf8')),
    );
    expect(Result.getOrUndefined(answer)?.totals).toMatchObject({
      diagrams: written.model.diagrams.length,
      elements: written.model.elements.length,
      threats: written.model.threats.length,
    });
  });

  it('counts what it could not take over by kind, and names the report listing each one, which then does', () => {
    const tree = editableTree();
    const workspace = Result.getOrThrow(openWorkspace({ root: tree.root }));
    copyFileSync(
      testDataPath('tmbom/example.json'),
      join(tree.root, 'bom.json'),
    );
    const every = Result.getOrThrow(
      readOrImport(readFileSync(testDataPath('tmbom/example.json'), 'utf8')),
    ).divergences;
    const answer = converted(tree.root, 'bom.json');
    const kinds = divergenceKinds(every, 'kinds');

    expect(Result.getOrUndefined(answer)?.divergences).toEqual(kinds);
    expect(linesOf(answer).slice(-kinds.length - 1)).toEqual([
      ...kinds.map(({ text }) => text),
      'Each one: saer_report `divergences` with file "bom.json".',
    ]);
    expect(Buffer.byteLength(linesOf(answer).join('\n'))).toBeLessThan(2048);

    const listed: Divergence[] = [];
    for (let offset: number | undefined = 0; offset !== undefined;) {
      const page: ValidateResult = Result.getOrThrow(
        validate(workspace, { file: 'bom.json', offset }),
      );
      listed.push(...page.divergences);
      offset = page.counts.nextOffset;
    }
    expect(listed).toEqual(every);
  });

  it('says when it wrote version 3, in its result and in a line', () => {
    const tree = editableTree();
    copyFileSync(
      testDataPath('otm/multi-diagram.json'),
      join(tree.root, 'multi-diagram.json'),
    );
    const answer = converted(tree.root, 'multi-diagram.json', 'converted.yaml');
    expect(Result.getOrUndefined(answer)).toMatchObject({
      movedToVersion3: true,
      savesAsVersion: 3,
    });
    expect(linesOf(answer)[2]).toMatch(
      /^format version: moved to Saerskriven YAML version 3/u,
    );
  });

  it('says nothing of version 3 where version 2 holds the model', () => {
    const tree = editableTree();
    const answer = converted(tree.root, otmFile, 'converted.yaml');
    expect(Result.getOrUndefined(answer)?.savesAsVersion).toBe(2);
    expect(Result.getOrUndefined(answer)?.movedToVersion3).toBeUndefined();
    expect(
      linesOf(answer).some((line) => line.startsWith('format version:')),
    ).toBe(false);
  });

  it('reads TM-BOM as well, and says which it read', () => {
    const tree = editableTree();
    const answer = converted(tree.root, tmbomFile, 'converted.yaml');
    expect(Result.getOrUndefined(answer)?.source.format).toEqual('tmbom');
  });

  it('refuses a target already holding a file, leaving its bytes alone', () => {
    const tree = editableTree();
    const before = readFileSync(join(tree.root, modelFile));
    const refused = converted(tree.root, otmFile, modelFile);
    expect(readFileSync(join(tree.root, modelFile))).toEqual(before);
    expect(refusalOf(refused).join('\n')).toContain('is already there');
  });

  it('writes a YAML source beside itself under a name of its own, never over it', () => {
    const tree = editableTree();
    copyFileSync(join(tree.root, tmbomFile), join(tree.root, 'system.yaml'));
    const answer = importIntoModel(
      Result.getOrThrow(openWorkspace({ root: tree.root })),
      importArgumentsSchema.parse({ file: 'system.yaml' }),
    );
    expect(Result.getOrUndefined(answer)?.file).toBe('system.saerskriven.yaml');
    expect(readFileSync(join(tree.root, 'system.yaml'), 'utf8')).toBe(
      readFileSync(join(tree.root, tmbomFile), 'utf8'),
    );
    expect(besideAsYaml('dragon.json')).toBe('dragon.yaml');
    expect(besideAsYaml('system.yml')).toBe('system.yaml');
    expect(besideAsYaml('System.YAML')).toBe('System.saerskriven.yaml');
  });

  it('refuses a file that is neither OTM nor TM-BOM, writing nothing', () => {
    const tree = editableTree();
    const refused = converted(tree.root, modelFile, 'converted.yaml');
    expect(refusalOf(refused).join('\n')).toContain('was not converted');
  });

  it('escapes a source path that carries a control character', () => {
    const tree = editableTree();
    copyFileSync(join(tree.root, otmFile), join(tree.root, forgedPathSegment));
    const answer = converted(
      tree.root,
      forgedPathSegment,
      'converted-forged.yaml',
    );
    expect(
      Result.match(answer, {
        onFailure: (lines) => lines,
        onSuccess: renderImport,
      })[0],
    ).toEqual('converted: model\\u001b[31m\\u0007.yaml (otm)');
  });
});

describe('converting a Threat Dragon file', () => {
  it('writes it beside itself as Saerskriven YAML, where every edit is kept', () => {
    const tree = editableTree();
    const workspace = Result.getOrThrow(openWorkspace({ root: tree.root }));
    const answer = importIntoModel(
      workspace,
      importArgumentsSchema.parse({ file: dragonFile }),
    );
    expect({
      file: Result.getOrUndefined(answer)?.file,
      source: Result.getOrUndefined(answer)?.source,
    }).toEqual({
      file: 'dragon.yaml',
      source: { file: dragonFile, format: 'threat-dragon' },
    });
    const text = readFileSync(join(tree.root, 'dragon.yaml'), 'utf8');
    expect(Result.getOrUndefined(readAnyFormat(text))?.format).toBe(
      'saerskriven-yaml',
    );
    const edited = changeModel(
      workspace,
      changeArgumentsSchema.parse({
        file: 'dragon.yaml',
        revision: revisionOf(Buffer.from(text)),
        changes: [
          {
            op: 'put',
            record: 'element',
            id: 'store-archive',
            tags: ['v2'],
          },
        ],
      }),
    );
    expect(Result.isSuccess(edited)).toBe(true);
  });

  it('refuses a Saerskriven YAML file, which needs no conversion', () => {
    const tree = editableTree();
    expect(linesOf(converted(tree.root, modelFile, 'again.yaml'))).toContain(
      'It is a Saerskriven YAML file already, which needs no conversion: change it with saer_change.',
    );
  });
});
