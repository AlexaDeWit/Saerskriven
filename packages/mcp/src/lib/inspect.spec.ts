import { capabilitiesOf, featuresNotKept } from '@saerskriven/formats';
import { parseModel } from '@saerskriven/model';
import { fixtureOf } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { withinBudget } from './budget.js';
import { inspect, outlineLimit, renderInspection } from './inspect.js';
import { largeModelWorkspace, ownModel } from './large-model.fixtures.js';
import {
  answerOf,
  everyRecordTree,
  featureCompleteWorkspace,
  forgedIdsTree,
  forgedLinesIn,
  forgedPathTree,
  recordLinksTree,
  refusalOf,
  sharedTree,
  twoDiagramsWorkspace,
} from './read-tools.fixtures.js';
import { readNamed } from './reading.js';
import { workspaceTree } from './workspace.fixtures.js';
import { openWorkspace } from './workspace.js';

const tree = workspaceTree();

const workspace = Result.getOrThrow(openWorkspace({ root: tree.root }));

const rendered = (file?: string): readonly string[] =>
  Result.match(inspect(workspace, { file }), {
    onFailure: (refusal) => refusal,
    onSuccess: renderInspection,
  });

describe('what an inspection reads as', () => {
  it('states the file, the format, the handle and the counts', () => {
    expect(rendered('small.yaml')).toEqual([
      'file: small.yaml',
      'format: saerskriven-yaml',
      'saves as: version 2',
      expect.stringMatching(/^revision: sha256:[0-9a-f]{64}$/u),
      'title: Small',
      'owner: Owner',
      'contributors: none',
      'assumptions that apply to the model:',
      'totals: diagrams 0, elements 0, threats 1, mitigations 0, assumptions 0',
      'diagrams:',
      'divergences:',
      'No divergence recorded.',
    ]);
  });

  it('offers the candidates where no file was named and none is default', () => {
    expect(rendered()[0]).toEqual(
      'No file was named and this server carries no default, so these are the model files under the root:',
    );
  });

  it('reads the default file where a call names none', () => {
    const withDefault = Result.getOrThrow(
      openWorkspace({ root: tree.root, file: 'small.yaml' }),
    );
    expect(
      Result.map(
        inspect(withDefault, {}),
        (inspection) => inspection.result.kind,
      ),
    ).toEqual(Result.succeed('inspected'));
  });
});

describe('an inspection of a model sharing elements between diagrams', () => {
  const inspection = Result.getOrThrow(inspect(sharedTree(), {}));
  const { result } = inspection;

  it('counts the elements on more than one diagram, so the counts of the diagrams add up', () => {
    expect(
      result.kind === 'inspected' ? result.totals?.sharedElements : 0,
    ).toBe(4);
    expect(
      result.kind === 'inspected'
        ? result.diagrams.reduce((sum, { elements }) => sum + elements, 0)
        : 0,
    ).toBe(
      result.kind === 'inspected'
        ? (result.totals?.elements ?? 0) + (result.totals?.sharedElements ?? 0)
        : -1,
    );
  });

  it('names that count and the version the model saves as in its text', () => {
    const lines = renderInspection(inspection);
    expect(lines).toContain('saves as: version 3');
    expect(lines.find((line) => line.startsWith('totals: '))).toMatch(
      /, elements \d+ \(4 on more than one diagram\), /u,
    );
  });
});

describe('the metadata an inspection names', () => {
  it('names the description and every contributor after the owner', () => {
    const lines = renderInspection(
      Result.getOrThrow(inspect(everyRecordTree(), {})),
    );
    const owner = lines.indexOf('owner: Alexandra de Wit');
    expect(lines.slice(owner + 1, owner + 3)).toEqual([
      'description: Sample model exercising every record kind.',
      'contributors: "Alexandra de Wit"',
    ]);
  });
});

describe('the assumptions an inspection lists', () => {
  const scoped = Result.getOrThrow(inspect(recordLinksTree(), {}));

  it('lists every assumption that applies to the model, and none that does not', () => {
    expect(
      scoped.result.kind === 'inspected'
        ? scoped.result.assumptions?.map(({ id, threats }) => ({ id, threats }))
        : [],
    ).toEqual([
      { id: 'assumption-reviewed', threats: ['threat-tamper-order'] },
      { id: 'assumption-hand-written', threats: [] },
    ]);
  });

  it('names them in its text after the metadata', () => {
    const lines = renderInspection(scoped);
    const heading = lines.indexOf('assumptions that apply to the model:');
    expect(lines.indexOf('owner: Alexandra de Wit')).toBeLessThan(heading);
    expect(lines.slice(heading + 1, heading + 3)).toEqual([
      expect.stringMatching(/^ {2}"assumption-reviewed" \(valid\): /u),
      expect.stringMatching(/^ {2}"assumption-hand-written" \(valid\): /u),
    ]);
  });
});

describe('an inspection of a diagram whose id carries a line feed', () => {
  it('forges no line in its text', () => {
    const inspection = Result.getOrThrow(inspect(forgedIdsTree(), {}));
    expect(forgedLinesIn(renderInspection(inspection))).toEqual([]);
  });
});

describe('an inspection of a file whose path carries a control character', () => {
  it('escapes it in the file: line', () => {
    const inspection = Result.getOrThrow(inspect(forgedPathTree(), {}));
    expect(renderInspection(inspection)[0]).toEqual(
      'file: model\\u001b[31m\\u0007.yaml',
    );
  });
});

describe('the outline an inspection gives of a large model', () => {
  const large = largeModelWorkspace(26);
  const inspected = (args: Parameters<typeof inspect>[1]) => {
    const { result } = answerOf(inspect(large, args));
    if (result.kind !== 'inspected') {
      throw new Error('expected an inspected model');
    }
    return result;
  };

  it('outlines each diagram by kind, open threats and shared elements, paged', () => {
    const first = inspected({});
    const shown = first.diagramCounts.returned;
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThanOrEqual(outlineLimit);
    expect(first.diagrams).toHaveLength(shown);
    expect(first.diagramCounts).toEqual({
      matched: 52,
      offset: 0,
      returned: shown,
      truncated: true,
      nextOffset: shown,
    });
    const [read] = first.diagrams;
    expect(read?.kinds.boundaries).toBe(2);
    expect(read?.elements).toBe(
      Object.values(read?.kinds ?? {}).reduce((sum, one) => sum + one, 0),
    );
    expect(read?.openThreats).toBeLessThanOrEqual(read?.threats ?? 0);
    expect(first.boundaries).toBeUndefined();
    expect(renderInspection({ root: '', result: first })).toContain(
      `diagrams: ${String(shown)} of 52, from offset 0. Call saer_overview with \`offset\` ${String(shown)} for the rest, or name a \`diagram\` for its trust boundaries.`,
    );
  });

  it('stops at 50 diagrams where the budget allows more', () => {
    const small = answerOf(readNamed(twoDiagramsWorkspace(), undefined)).model;
    const { result } = answerOf(inspect(largeModelWorkspace(30, small), {}));
    expect(
      result.kind === 'inspected' ? result.diagramCounts : undefined,
    ).toEqual({
      matched: 60,
      offset: 0,
      returned: outlineLimit,
      truncated: true,
      nextOffset: outlineLimit,
    });
  });

  it('reads on from the offset the outline carries', () => {
    const next = inspected({ offset: outlineLimit });
    expect(next.diagrams.map(({ id }) => id)).toEqual([
      'read-and-render-s25',
      'agent-and-desktop-s25',
    ]);
    expect(next.diagramCounts.nextOffset).toBeUndefined();
  });

  it("lists a named diagram's trust boundaries with what each holds and what crosses it", () => {
    const one = inspected({ diagram: 'agent-and-desktop-s3' });
    expect(one.diagram).toBe('agent-and-desktop-s3');
    expect(one.diagrams.map(({ id }) => id)).toEqual(['agent-and-desktop-s3']);
    expect(one.boundaries).toEqual([
      expect.objectContaining({
        diagram: 'agent-and-desktop-s3',
        id: 'tb-untrusted-s3',
        shape: 'curve',
        holds: [],
        crosses: ['fl-tool-call-s3', 'fl-renderer-bridge-s3'],
      }),
      expect.objectContaining({
        id: 'tb-desktop-s3',
        shape: 'box',
        holds: ['el-main-s3'],
        crosses: ['fl-bridge-main-s3', 'fl-main-fs-s3'],
      }),
    ]);
    expect(renderInspection({ root: '', result: one })).toEqual(
      expect.arrayContaining([
        'trust boundaries:',
        '    holds: "el-main-s3"',
        '    crossed by: "fl-bridge-main-s3", "fl-main-fs-s3"',
      ]),
    );
  });

  it("leaves out of a named diagram's outline what the model's own outline says, its title aside", () => {
    const one = inspected({ diagram: 'agent-and-desktop-s3' });
    expect(one.metadata).toEqual({ title: ownModel().metadata.title });
    expect([one.assumptions, one.totals]).toEqual([undefined, undefined]);
    const lines = renderInspection({ root: '', result: one });
    expect(
      lines.filter((line) => /^(?:owner|description|totals): /u.test(line)),
    ).toEqual([]);
  });

  it('lists 50 of what a boundary holds, with how many there are', () => {
    const crowd = Array.from(
      { length: 60 },
      (_, at) => `el-core-c${String(at)}`,
    );
    const own = ownModel();
    const core = own.elements.filter(({ id }) => id === 'el-core');
    const crowded = fixtureOf(
      parseModel({
        ...own,
        elements: [
          ...own.elements,
          ...crowd.flatMap((id) => core.map((held) => ({ ...held, id }))),
        ],
        diagrams: own.diagrams.map((diagram) => ({
          ...diagram,
          placements: diagram.placements.flatMap((placement) =>
            placement.element === 'el-main'
              ? [
                  placement,
                  ...crowd.map((id) => ({ ...placement, element: id })),
                ]
              : [placement],
          ),
        })),
      }),
    );
    const { result } = answerOf(
      inspect(largeModelWorkspace(1, crowded), {
        diagram: 'agent-and-desktop-s0',
      }),
    );
    const desktop =
      result.kind === 'inspected'
        ? result.boundaries?.find(({ id }) => id === 'tb-desktop-s0')
        : undefined;
    expect(desktop?.holds).toHaveLength(50);
    expect(desktop?.holdsCount).toBe(61);
  });

  it('refuses a diagram the model does not hold', () => {
    expect(refusalOf(inspect(large, { diagram: 'nowhere' }))).toContain(
      'The model holds no diagram named "nowhere".',
    );
  });

  it('stays within the read budget', () => {
    expect(withinBudget(renderInspection(answerOf(inspect(large, {}))))).toBe(
      true,
    );
  });
});

describe('an inspection of a file with divergences', () => {
  it('lists them beside the outline', () => {
    const { result } = answerOf(inspect(featureCompleteWorkspace(), {}));
    expect(
      result.kind === 'inspected' ? result.divergenceCounts.returned : 0,
    ).toBeGreaterThan(0);
  });
});

describe('an inspection of a file whose format does not keep every feature', () => {
  const notKept = featuresNotKept(capabilitiesOf('threat-dragon'));

  it('lists the features the format does not keep as designed', () => {
    const { result } = answerOf(inspect(featureCompleteWorkspace(), {}));
    expect(result.kind === 'inspected' ? result.notKept : undefined).toEqual(
      notKept,
    );
  });

  it('names them and the convert step in one line after the reading', () => {
    const lines = Result.getOrThrow(
      Result.map(inspect(featureCompleteWorkspace(), {}), renderInspection),
    );
    expect(lines.slice(2, 4)).toEqual([
      expect.stringMatching(/^revision: /u),
      `not kept as designed: ${notKept.join(', ')} (saer_change refuses a batch that adds one; saer_new \`import\` converts the file to Saerskriven YAML, which keeps all)`,
    ]);
  });

  it('carries no such field or line for a Saerskriven YAML file', () => {
    const { result } = answerOf(inspect(workspace, { file: 'small.yaml' }));
    expect(result.kind === 'inspected' && 'notKept' in result).toBe(false);
    expect(
      rendered('small.yaml').some((line) => line.startsWith('not kept')),
    ).toBe(false);
  });
});
