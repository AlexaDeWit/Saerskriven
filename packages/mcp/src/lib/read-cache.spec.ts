import { saerskrivenYamlCodec } from '@saerskriven/formats';
import { sharedModel } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { heldReads } from './read-cache.js';
import { readNamed, type ModelReading } from './reading.js';
import { treeHolding } from './read-tools.fixtures.js';
import type { ModelWorkspace } from './workspace.js';

const sharedYaml = saerskrivenYamlCodec.write(sharedModel).output;

// A comment changes the bytes, and so the revision, and nothing the model holds.
const yamlNumbered = (number: number): string =>
  `${sharedYaml}# copy ${String(number)}\n`;

const read = (workspace: ModelWorkspace): ModelReading =>
  Result.getOrThrow(readNamed(workspace, undefined));

const rewritten = (workspace: ModelWorkspace, yaml: string): void => {
  writeFileSync(join(workspace.root, 'model.yaml'), yaml);
};

describe('the parse a read tool shares', () => {
  it('answers an unchanged file with the parse an earlier read made', () => {
    const workspace = treeHolding(yamlNumbered(1));
    const first = read(workspace);
    const second = read(workspace);
    expect(second.model).toBe(first.model);
    expect(second.revision).toBe(first.revision);
  });

  it('parses a changed file again', () => {
    const workspace = treeHolding(yamlNumbered(2));
    const before = read(workspace);
    rewritten(
      workspace,
      saerskrivenYamlCodec.write({
        ...sharedModel,
        metadata: { ...sharedModel.metadata, title: 'Renamed' },
      }).output,
    );
    const after = read(workspace);
    expect(after.revision).not.toBe(before.revision);
    expect(after.model.metadata.title).toBe('Renamed');
  });

  it('hands out a model no tool can change for the next call', () => {
    const { model } = read(treeHolding(yamlNumbered(3)));
    expect(() => {
      (model.elements as unknown[]).push(model.elements[0]);
    }).toThrow(TypeError);
    expect(Object.isFrozen(model.elements[0])).toBe(true);
  });

  it(`keeps the last ${String(heldReads)} files parsed, and parses an older one again`, () => {
    const [oldestWorkspace, ...newerWorkspaces] = Array.from(
      { length: heldReads + 1 },
      (_, index) => treeHolding(yamlNumbered(100 + index)),
    );
    const oldest = read(oldestWorkspace);
    const newer = newerWorkspaces.map(read);
    for (const [index, workspace] of newerWorkspaces.entries()) {
      expect(read(workspace).model).toBe(newer[index]?.model);
    }
    expect(read(oldestWorkspace).model).not.toBe(oldest.model);
  });

  it('parses a file that failed to read again once it reads', () => {
    const workspace = treeHolding('formatVersion: 2\nelements: [\n');
    expect(Result.isFailure(readNamed(workspace, undefined))).toBe(true);
    rewritten(workspace, yamlNumbered(4));
    expect(read(workspace).model.elements).toHaveLength(
      sharedModel.elements.length,
    );
  });
});
