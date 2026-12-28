import { saerskrivenYamlCodec } from '@saerskriven/formats';
import { compareModels, type Model, type Threat } from '@saerskriven/model';
import { Result } from 'effect';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare, comparisonLines, renderComparison } from './compare.js';
import { dragonFile, editableModel, editableTree } from './edit.fixtures.js';
import { withinBudget } from './budget.js';
import { largeModel } from './large-model.fixtures.js';
import { answerOf, refusalOf } from './read-tools.fixtures.js';
import { categoryName } from './threat-rows.js';
import { openWorkspace, type ModelWorkspace } from './workspace.js';

const renamedStore = {
  ...editableModel,
  elements: editableModel.elements.map((element) =>
    element.id === 'element-db' ? { ...element, name: 'Ledger' } : element,
  ),
};

const categorized = (category: Threat['category']): Model => ({
  ...editableModel,
  threats: editableModel.threats.map((threat) => ({
    ...threat,
    category,
  })),
});

/** A root holding `first` as `first.yaml` and `second` as `second.yaml`. */
function pairTree(
  second: Model = editableModel,
  first: Model = editableModel,
): ModelWorkspace {
  const root = mkdtempSync(join(tmpdir(), 'saerskriven-mcp-compare-'));
  writeFileSync(
    join(root, 'first.yaml'),
    saerskrivenYamlCodec.write(first).output,
  );
  writeFileSync(
    join(root, 'second.yaml'),
    saerskrivenYamlCodec.write(second).output,
  );
  return Result.getOrThrow(openWorkspace({ root, file: 'first.yaml' }));
}

describe('what the compare report of saer_report gives', () => {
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

  it('names a category as a change takes it, in the rows and in the text', () => {
    const recategorized = categorized({
      methodology: 'custom',
      methodologyName: 'House list',
      category: 'process gap',
    });
    const result = answerOf(
      compare(pairTree(recategorized), { other: 'second.yaml' }),
    );
    const [was] = editableModel.threats;
    const wasNamed = was === undefined ? '' : categoryName(was.category);
    expect(result.differences[0]?.fields).toEqual([
      {
        field: 'category',
        inFile: wasNamed,
        inOther: 'House list/process gap',
      },
    ]);
    const lines = [
      `    first.yaml: "${wasNamed}"`,
      '    second.yaml: "House list/process gap"',
    ];
    expect(renderComparison(result)).toEqual(expect.arrayContaining(lines));
    expect(
      comparisonLines(
        'first.yaml',
        'second.yaml',
        compareModels(editableModel, recategorized),
      ),
    ).toEqual(expect.arrayContaining(lines));
  });

  it('keeps two categories that would read the same as the files hold them', () => {
    const known = { methodology: 'STRIDE', category: 'spoofing' } as const;
    const custom = {
      methodology: 'custom',
      methodologyName: 'STRIDE',
      category: 'spoofing',
    } as const;
    const result = answerOf(
      compare(pairTree(categorized(custom), categorized(known)), {
        other: 'second.yaml',
      }),
    );
    expect(result.differences[0]?.fields).toEqual([
      { field: 'category', inFile: known, inOther: custom },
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

describe('the differences of two models of many systems', () => {
  const many = largeModel(8);
  const retitled = {
    ...many,
    threats: many.threats.map((threat) => ({
      ...threat,
      title: `${threat.title}, retitled`,
    })),
  };
  const tree = pairTree(retitled, many);
  const first = answerOf(compare(tree, { other: 'second.yaml' }));

  it('stop at the read budget, counting every record that differs', () => {
    expect(withinBudget(renderComparison(first))).toBe(true);
    expect(first.counts.matched).toBe(many.threats.length);
    expect(first.differences).toHaveLength(first.counts.returned ?? 0);
    expect(renderComparison(first)[0]).toBe(
      `The two files share ${String(first.shared)} records, and ${String(many.threats.length)} of them differ.`,
    );
    expect(renderComparison(first).at(-1)).toBe(
      `records that differ: ${String(first.counts.returned)} of ${String(many.threats.length)}, from offset 0. Use \`offset\` ${String(first.counts.nextOffset)} for the rest.`,
    );
  });

  it('read on from the offset a cut list carries', () => {
    const next = answerOf(
      compare(tree, { other: 'second.yaml', offset: first.counts.nextOffset }),
    );
    expect(next.counts.offset).toBe(first.counts.returned);
    expect(next.differences[0]?.id).not.toBe(first.differences[0]?.id);
  });
});
