import { saerskrivenYamlCodec } from '@saerskriven/formats';
import { elementId, sharedModel } from '@saerskriven/model/fixtures';
import {
  openThreatsBySeverity,
  threatCountByElement,
  threatIdSchema,
  threatsOnDiagrams,
  type Threat,
} from '@saerskriven/model';
import { withinBudget } from './budget.js';
import {
  coverage,
  coverageArgumentsSchema,
  renderCoverage,
} from './coverage.js';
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

describe('the summary the coverage report answers with', () => {
  it('counts the elements drawn, and says nothing of those with no threat', () => {
    expect(reported.summary.elements).toBe(threatCountByElement(model).size);
    expect(JSON.stringify(reported)).not.toMatch(/unanaly/iu);
    expect(renderCoverage(reported).join('\n')).not.toMatch(/no threat/iu);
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
        expect.stringMatching(/^(?:perElement|drawing)$/u),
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
  it('is per element or of the drawing, and none lists the elements with no threat', () => {
    expect(coverageArgumentsSchema.shape.section.unwrap().options).toEqual([
      'perElement',
      'drawing',
    ]);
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
    expect([only.diagrams, only.perElement]).toEqual([undefined, undefined]);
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

describe('open threats that name no element', () => {
  const [held] = sharedModel.threats;
  const threat = (id: string, fields: Partial<Threat>): Threat[] =>
    held === undefined
      ? []
      : [
          {
            ...held,
            id: threatIdSchema.parse(id),
            status: 'open',
            elements: [],
            appliesToModel: false,
            ...fields,
          },
        ];
  const threats = [
    ...threat('threat-shared', { elements: [elementId('payments-api')] }),
    ...threat('threat-on-model', { appliesToModel: true }),
    ...threat('threat-on-nothing', {}),
    ...threat('threat-settled', { status: 'mitigated' }),
  ].map((one, index) => ({ ...one, number: index + 1 }));
  const tree = treeHolding(
    saerskrivenYamlCodec.write({
      ...sharedModel,
      mitigations: [],
      assumptions: [],
      threats,
      lastIssuedThreatNumber: threats.length,
    }).output,
  );

  it('are counted apart, applying to the model or not, since no diagram counts them', () => {
    const whole = answerOf(coverage(tree, {}));
    expect(whole.diagrams?.map(({ open }) => open)).toEqual([1, 1]);
    expect(whole.summary.openOnNoDiagram).toBe(2);
    expect(renderCoverage(whole)).toContain(
      "open threats on no element, in no diagram's count: 2",
    );
  });

  it('go unsaid where a diagram is named, and in a model with none', () => {
    for (const { summary } of [
      answerOf(coverage(tree, { diagram: 'payments' })),
      answerOf(coverage(sharedTree(), {})),
    ]) {
      expect(summary).not.toHaveProperty('openOnNoDiagram');
    }
  });
});
