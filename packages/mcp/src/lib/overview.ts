import { Result } from 'effect';
import { z } from 'zod';
import { coverageOf, coverageResultSchema } from './coverage.js';
import {
  inspect,
  inspectArgumentsSchema,
  inspectOutputSchema,
  inspectResultSchema,
  renderInspection,
} from './inspect.js';
import { readBudget } from './budget.js';
import { readNamed } from './reading.js';
import type { ModelWorkspace } from './workspace.js';

export const overviewArgumentsSchema = inspectArgumentsSchema;

export type OverviewArguments = z.infer<typeof overviewArgumentsSchema>;

const coverageSummarySchema = coverageResultSchema.shape.summary.describe(
  'What the model, or the named diagram, has analyzed: the elements drawn, how many no threat references, the open threats by severity, and the drawing problems.',
);

export const overviewResultSchema = inspectResultSchema.extend({
  coverage: coverageSummarySchema.optional(),
});

/** {@link overviewResultSchema} as the tool advertises it. */
export const overviewOutputSchema = inspectOutputSchema.extend({
  coverage: coverageSummarySchema.optional(),
});

export type OverviewResult = z.infer<typeof overviewResultSchema>;

export const overviewDescription = [
  'Start here: one model in one call, with its `revision` for saer_change, totals, divergences, coverage and a row per diagram. `diagram` outlines one diagram, with what each trust boundary holds and what crosses it.',
  'Never read a model file whole; go on with saer_find and saer_get. With no `file` and no default, lists the model files.',
].join(' ');

/**
 * {@link inspect}, with the coverage summary of what it outlines: the whole
 * model, or the diagram named. The outline gives up the room the summary's
 * lines take, so the whole stays within the read budget.
 */
export function overview(
  workspace: ModelWorkspace,
  args: OverviewArguments,
): Result.Result<OverviewResult, readonly string[]> {
  if (args.file === undefined && workspace.defaultFile === undefined) {
    return inspect(workspace, args);
  }
  return Result.flatMap(readNamed(workspace, args.file), (reading) =>
    Result.flatMap(
      coverageOf(reading, { diagram: args.diagram }),
      ({ summary }) => {
        const lines = coverageLines(summary);
        return Result.map(
          inspect(
            workspace,
            args,
            readBudget -
              new TextEncoder().encode(`\n${lines.join('\n')}`).length,
          ),
          (inspection): OverviewResult => ({
            ...inspection,
            coverage: summary,
          }),
        );
      },
    ),
  );
}

/** The overview as the lines its text result carries. */
export function renderOverview(result: OverviewResult): readonly string[] {
  const { coverage, ...inspection } = result;
  return [
    ...renderInspection(inspection),
    ...(coverage === undefined ? [] : coverageLines(coverage)),
  ];
}

function coverageLines(
  coverage: NonNullable<OverviewResult['coverage']>,
): readonly string[] {
  return [
    `analyzed: elements drawn ${String(coverage.elements)}, with no threat recorded ${String(coverage.unanalyzed)}`,
    `open threats by severity: ${coverage.open
      .map(({ severity, count }) => `${severity} ${String(count)}`)
      .join(', ')}`,
    `drawing problems: ${String(coverage.drawingProblems)}`,
  ];
}
