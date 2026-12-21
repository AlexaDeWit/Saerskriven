import { Result } from 'effect';
import { withinBudget } from './budget.js';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { helpTopics } from './change.js';
import { changeHelp, renderChangeHelp } from './change-help.js';
import { editableTree, modelFile, otmFile } from './edit.fixtures.js';
import { find, findArgumentsSchema } from './find.js';
import { get, getArgumentsSchema } from './get.js';
import { largeModelWorkspace } from './large-model.fixtures.js';
import { newArgumentsSchema, newModel } from './new.js';
import { overview, renderOverview } from './overview.js';
import {
  answerOf,
  featureCompleteWorkspace,
  refusalOf,
} from './read-tools.fixtures.js';
import { report, reportArgumentsSchema } from './report.js';
import { openWorkspace } from './workspace.js';

const own = largeModelWorkspace(1);

const found = (args: Record<string, unknown>) =>
  find(own, findArgumentsSchema.parse(args));

const got = (args: Record<string, unknown>, workspace = own) =>
  get(workspace, getArgumentsSchema.parse(args));

const reported = (args: Record<string, unknown>) =>
  report(own, reportArgumentsSchema.parse(args));

describe('saer_find', () => {
  it('finds the threats attached to an element with the threat search', () => {
    const answer = answerOf(found({ type: 'threats', element: 'el-read-s0' }));
    expect(answer.type).toBe('threats');
    expect(answer.threats?.threats.map(({ id }) => id)).toContain(
      'th-nesting-s0',
    );
  });

  it('finds the elements a trust boundary holds', () => {
    const answer = answerOf(
      found({ type: 'elements', within: 'tb-saerskriven-s0' }),
    );
    expect(answer.elements?.elements.length).toBeGreaterThan(0);
  });

  it('finds the records linked to a threat', () => {
    const answer = answerOf(
      found({ type: 'records', threat: 'th-oversize-s0' }),
    );
    expect(answer.records?.records.length).toBeGreaterThan(0);
  });

  it('refuses a filter the type does not take, naming it', () => {
    expect(refusalOf(found({ type: 'records', severity: 'high' }))).toEqual([
      "Finding records takes no `severity`. Each filter's description says which types take it.",
    ]);
  });
});

describe('saer_get', () => {
  it('reads an element by its id and by its exact name alike', () => {
    expect(answerOf(got({ ref: 'el-read-s0' })).record).toBe('element');
    const named = answerOf(got({ ref: 'Threat model file' }));
    expect(named.element?.element.id).toBe('el-model-file-s0');
  });

  it('reads a threat by its id and by its number alike', () => {
    expect(answerOf(got({ ref: 'th-nesting-s0' })).threat?.threat.id).toBe(
      'th-nesting-s0',
    );
    expect(answerOf(got({ ref: '2' })).threat?.threat.id).toBe('th-nesting-s0');
  });

  it('reads a mitigation and an assumption in full', () => {
    expect(answerOf(got({ ref: 'mit-read-limits-s0' })).record).toBe(
      'mitigation',
    );
    expect(answerOf(got({ ref: 'as-hostile-input-s0' })).record).toBe(
      'assumption',
    );
  });

  it('refuses a ref no record holds, pointing to saer_find', () => {
    expect(refusalOf(got({ ref: 'nowhere' }))).toEqual([
      'The model holds no record "nowhere". saer_find lists ids.',
    ]);
  });

  it('refuses a ref of another kind than `record` names', () => {
    expect(refusalOf(got({ ref: 'th-nesting-s0', record: 'element' }))).toEqual(
      ['The model holds no element "th-nesting-s0". saer_find lists ids.'],
    );
  });

  it('refuses the neighbourhood arguments on a read of another record than an element', () => {
    expect(refusalOf(got({ ref: 'th-nesting-s0', depth: 2 }))).toEqual([
      "A threat read takes no `depth`, which shape an element's neighbourhood.",
    ]);
  });

  it('refuses a name more than one element carries, through the element read', () => {
    expect(
      refusalOf(got({ ref: 'Electron main' }, largeModelWorkspace(2)))[0],
    ).toBe('More than one element is named "Electron main".');
  });
});

describe('saer_report', () => {
  it('gives each report under its own key', () => {
    expect(answerOf(reported({ report: 'register' })).register).toBeDefined();
    expect(answerOf(reported({ report: 'coverage' })).coverage).toBeDefined();
    expect(
      answerOf(reported({ report: 'divergences' })).divergences,
    ).toBeDefined();
  });

  it('refuses an argument the report does not take, naming it', () => {
    expect(
      refusalOf(reported({ report: 'divergences', severity: 'high' })),
    ).toEqual([
      "The divergences report takes no `severity`. Each argument's description says which reports take it.",
    ]);
  });

  it('refuses a comparison with no second file', () => {
    expect(refusalOf(reported({ report: 'compare' }))).toEqual([
      'The compare report takes `other`, the second model file.',
    ]);
  });
});

describe('saer_overview', () => {
  it('adds what is analyzed to the outline', () => {
    const lines = renderOverview(
      answerOf(overview(featureCompleteWorkspace(), {})),
    );
    expect(lines.some((line) => line.startsWith('analyzed:'))).toBe(true);
    expect(
      lines.some((line) => line.startsWith('open threats by severity:')),
    ).toBe(true);
  });
});

const made = (args: Record<string, unknown>) => {
  const tree = editableTree();
  return {
    root: tree.root,
    answer: newModel(
      Result.getOrThrow(openWorkspace({ root: tree.root })),
      newArgumentsSchema.parse(args),
    ),
  };
};

describe('saer_new', () => {
  it('creates a model at a free path', () => {
    const { root, answer } = made({
      action: 'create',
      file: 'fresh.yaml',
      title: 'Fresh',
    });
    expect(answerOf(answer).created).toBeDefined();
    expect(existsSync(join(root, 'fresh.yaml'))).toBe(true);
  });

  it('imports a foreign model into Saerskriven YAML', () => {
    const { root, answer } = made({
      action: 'import',
      file: otmFile,
      target: 'converted.yaml',
    });
    expect(answerOf(answer).imported).toBeDefined();
    expect(existsSync(join(root, 'converted.yaml'))).toBe(true);
  });

  it('refuses a create with no title, and an import with metadata', () => {
    expect(
      refusalOf(made({ action: 'create', file: 'x.yaml' }).answer),
    ).toEqual(['A new model takes `title`.']);
    expect(
      refusalOf(
        made({ action: 'import', file: otmFile, title: 'Named' }).answer,
      ),
    ).toEqual([
      'An import takes its metadata from the file it converts: leave out `title`, `owner`, `description` and `contributors`.',
    ]);
  });

  it('never replaces a file', () => {
    expect(
      Result.isFailure(
        made({ action: 'create', file: modelFile, title: 'Again' }).answer,
      ),
    ).toBe(true);
  });
});

describe('saer_change_help', () => {
  it('gives rules and fields for every topic, within the read budget', () => {
    for (const topic of helpTopics) {
      const lines = renderChangeHelp(answerOf(changeHelp({ topics: [topic] })));
      expect(lines[1]?.length).toBeGreaterThan(0);
      expect(withinBudget(lines)).toBe(true);
    }
  });

  it('names a topic once, however often it is asked for', () => {
    expect(
      answerOf(changeHelp({ topics: ['threat', 'threat'] })).topics,
    ).toHaveLength(1);
  });

  it('refuses topics that would not fit one result, naming those that would', () => {
    const [refused] = refusalOf(changeHelp({ topics: [...helpTopics] }));
    expect(refused).toMatch(
      /^The fields and rules of 23 topics come to more than one result holds, so ask for fewer at a time: element, threat/u,
    );
  });

  it('reads as one block per topic', () => {
    expect(
      renderChangeHelp(answerOf(changeHelp({ topics: ['remove'] })))[0],
    ).toBe('remove:');
  });
});
