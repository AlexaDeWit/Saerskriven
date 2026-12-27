import { committedText } from '@saerskriven/model/fixtures';
import {
  elementsWithoutThreats,
  openThreatsBySeverity,
  threatCountByElement,
  threatsOnDiagrams,
} from '@saerskriven/model';
import { withinBudget } from './budget.js';
import { coverage, renderCoverage } from './coverage.js';
import { drawingChecks } from './drawing-checks.js';
import { largeModelWorkspace } from './large-model.fixtures.js';
import {
  answerOf,
  featureCompleteFile,
  featureCompleteWorkspace,
  refusalOf,
  sharedTree,
  treeHolding,
} from './read-tools.fixtures.js';
import { readNamed } from './reading.js';

const workspace = featureCompleteWorkspace();

const reported = answerOf(coverage(workspace, {}));

const reading = answerOf(readNamed(workspace, undefined));

const { model } = reading;

const placedIds = (section: 'unanalyzed' | 'perElement') =>
  answerOf(coverage(workspace, { section }))[section]?.map((row) => row.id) ??
  [];

describe('the summary the coverage report answers with', () => {
  it('counts the drawn elements no threat references', () => {
    const unanalyzed = new Set<string>(
      elementsWithoutThreats(model).map(({ id }) => id),
    );
    const drawn = placedIds('perElement');
    expect(reported.summary.elements).toBe(drawn.length);
    expect(reported.summary.unanalyzed).toBe(
      drawn.filter((id) => unanalyzed.has(id)).length,
    );
  });

  it('counts the open threats by each severity that has one', () => {
    expect(
      reported.summary.open.map((group) => [group.severity, group.count]),
    ).toEqual(
      Object.entries(openThreatsBySeverity(model)).flatMap(
        ([severity, threats]) =>
          threats.length === 0 ? [] : [[severity, threats.length]],
      ),
    );
  });

  it('counts the drawing problems, and the same for each diagram', () => {
    const checks = drawingChecks(model);
    const total = Object.values(checks).reduce(
      (sum, entries) => sum + entries.length,
      0,
    );
    expect(reported.summary.drawingProblems).toBe(total);
    expect(reported.diagrams?.map(({ id }) => id)).toEqual(
      model.diagrams.map(({ id }) => id),
    );
    expect(
      reported.diagrams?.reduce((sum, one) => sum + one.drawingProblems, 0),
    ).toBe(total);
  });

  it('lists no section where none was asked for', () => {
    expect(reported.section).toBeUndefined();
    expect(Object.keys(reported)).not.toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^(?:unanalyzed|perElement|drawing)$/u),
      ]),
    );
  });

  it('opens its text with the file, the format and the revision', () => {
    expect(renderCoverage(reported).slice(0, 3)).toEqual([
      `file: ${featureCompleteFile}`,
      'format: threat-dragon',
      `revision: ${reading.revision}`,
    ]);
  });
});

describe('a section of the coverage report', () => {
  it('lists the drawn elements the model coverage query calls unanalyzed', () => {
    const unanalyzed = new Set<string>(
      elementsWithoutThreats(model).map(({ id }) => id),
    );
    expect(placedIds('unanalyzed')).toEqual(
      placedIds('perElement').filter((id) => unanalyzed.has(id)),
    );
  });

  it('counts the threats of every element across every diagram', () => {
    expect(
      new Map(
        answerOf(
          coverage(workspace, { section: 'perElement' }),
        ).perElement?.map((row) => [row.id, row.threats]),
      ),
    ).toEqual(threatCountByElement(model));
  });

  it('lists the drawing problems of every diagram', () => {
    expect(
      answerOf(coverage(workspace, { section: 'drawing' })).drawing,
    ).toEqual(drawingChecks(model));
  });

  it('carries the section asked for and no other list', () => {
    const only = answerOf(coverage(workspace, { section: 'drawing' }));
    expect([only.diagrams, only.unanalyzed, only.perElement]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('lists each element once, with every diagram it is on', () => {
    const shared = answerOf(coverage(sharedTree(), { section: 'perElement' }));
    const ids = shared.perElement?.map(({ id }) => id);
    expect(ids).toEqual([...new Set(ids)]);
    expect(
      shared.perElement?.find(({ id }) => id === 'payments-api')?.diagrams,
    ).toEqual(['overview', 'payments']);
  });
});

describe('the coverage report narrowed to one diagram', () => {
  const tree = sharedTree();
  const shared = answerOf(readNamed(tree, undefined)).model;

  it('covers only the elements and the threats of that diagram', () => {
    const scoped = answerOf(
      coverage(tree, { diagram: 'payments', section: 'perElement' }),
    );
    const payments = shared.diagrams.filter(({ id }) => id === 'payments');
    expect(scoped.diagram).toBe('payments');
    expect(scoped.perElement?.map(({ id }) => id)).toEqual(
      payments.flatMap(({ placements }) =>
        placements.map(({ element }) => element),
      ),
    );
    expect(scoped.summary.open.reduce((sum, { count }) => sum + count, 0)).toBe(
      threatsOnDiagrams(shared, payments).filter(
        ({ status }) => status === 'open',
      ).length,
    );
    expect(scoped.diagrams).toBeUndefined();
  });

  it('refuses a diagram the model does not hold', () => {
    expect(refusalOf(coverage(tree, { diagram: 'nowhere' }))[0]).toBe(
      'The model holds no diagram named "nowhere".',
    );
  });
});

describe('the coverage report of a model of many systems', () => {
  const large = largeModelWorkspace(16);
  const all = answerOf(coverage(large, { section: 'perElement' }));

  it('stops a section at the read budget and reads on from where it stopped', () => {
    expect(withinBudget(renderCoverage(all))).toBe(true);
    expect(all.counts.nextOffset).toBeDefined();
    const next = answerOf(
      coverage(large, {
        section: 'perElement',
        offset: all.counts.nextOffset,
      }),
    );
    expect(next.counts.offset).toBe(all.counts.returned);
    expect(next.perElement?.[0]?.id).not.toBe(all.perElement?.[0]?.id);
    expect(renderCoverage(all).at(-1)).toBe(
      `rows: ${String(all.counts.returned)} of ${String(all.counts.matched)}, from offset 0. Call saer_report \`coverage\` with \`offset\` ${String(all.counts.nextOffset)} for the rest, or name a \`diagram\`.`,
    );
  });
});

describe('an element only an assumption links', () => {
  it('is still unanalyzed, since no threat references it', () => {
    const native = treeHolding(
      committedText('saerskriven/feature-complete.yaml'),
    );
    const listed = answerOf(
      coverage(native, { section: 'unanalyzed' }),
    ).unanalyzed?.map(({ id }) => id);
    expect(listed).toContain('store-archive');
  });
});
