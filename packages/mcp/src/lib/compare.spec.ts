import { saerskrivenYamlCodec } from '@saerskriven/formats';
import { Result } from 'effect';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare, renderComparison } from './compare.js';
import { dragonFile, editableModel, editableTree } from './edit.fixtures.js';
import { answerOf, refusalOf } from './read-tools.fixtures.js';
import { openWorkspace, type ModelWorkspace } from './workspace.js';

const renamedStore = {
  ...editableModel,
  elements: editableModel.elements.map((element) =>
    element.id === 'element-db' ? { ...element, name: 'Ledger' } : element,
  ),
};

/** A root holding the editable model as `first.yaml` and `second.yaml`. */
function pairTree(second = editableModel): ModelWorkspace {
  const root = mkdtempSync(join(tmpdir(), 'saerskriven-mcp-compare-'));
  writeFileSync(
    join(root, 'first.yaml'),
    saerskrivenYamlCodec.write(editableModel).output,
  );
  writeFileSync(
    join(root, 'second.yaml'),
    saerskrivenYamlCodec.write(second).output,
  );
  return Result.getOrThrow(openWorkspace({ root, file: 'first.yaml' }));
}

describe('what saer_compare reports', () => {
  it('finds no difference between a file and itself', () => {
    const result = answerOf(compare(pairTree(), { other: 'second.yaml' }));
    expect(result.differ).toBe(false);
    expect(result.differences).toEqual([]);
    expect(result.shared).toBeGreaterThan(0);
    expect(renderComparison(result)).toEqual([
      `The two files share ${String(result.shared)} records, and agree on each.`,
    ]);
  });

  it('names the field that differs, with the value in each file', () => {
    const result = answerOf(
      compare(pairTree(renamedStore), { other: 'second.yaml' }),
    );
    expect(result.differ).toBe(true);
    const [store] = result.differences;
    expect(store).toEqual({
      register: 'element',
      id: 'element-db',
      fields: [
        {
          field: 'name',
          inFile: editableModel.elements.find(({ id }) => id === 'element-db')
            ?.name,
          inOther: 'Ledger',
        },
      ],
    });
    expect(renderComparison(result).slice(1)).toEqual([
      'element "element-db"',
      '  name',
      `    first.yaml: ${JSON.stringify(store?.fields[0]?.inFile)}`,
      '    second.yaml: "Ledger"',
    ]);
  });

  it('refuses a file in another format and asks for a conversion', () => {
    const lines = refusalOf(
      compare(Result.getOrThrow(openWorkspace({ root: editableTree().root })), {
        file: 'model.yaml',
        other: dragonFile,
      }),
    );
    expect(lines).toEqual([
      `${dragonFile} reads as threat-dragon, and only Saerskriven YAML files are compared. Convert it first.`,
    ]);
  });
});
