import { escapedForTerminal, quotedForTerminal } from '@saerskriven/formats';
import {
  openThreatsBySeverity,
  severitySchema,
  threatCountByElement,
  threatsOnDiagrams,
  type Diagram,
  type Model,
  type Severity,
  type Threat,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import {
  checksOf,
  drawingChecks,
  drawingChecksSchema,
  problemsOf,
  problemText,
  type DrawingProblem,
} from './drawing-checks.js';
import {
  elementRow,
  elementRowSchema,
  elementsOnDiagrams,
  renderElement,
  type ElementRow,
} from './element-rows.js';
import { readBudget } from './budget.js';
import { fileArgumentSchema } from './path-arguments.js';
import {
  readNamed,
  readingSchema,
  renderReading,
  reportedReading,
  type ModelReading,
} from './reading.js';
import {
  budgetedPage,
  diagramsOf,
  listOffsetSchema,
  readOnLines,
  searchCountsSchema,
} from './search.js';
import type { ModelWorkspace } from './workspace.js';

export const coverageSections = ['perElement', 'drawing'] as const;

export const coverageArgumentsSchema = fileArgumentSchema.extend({
  diagram: z
    .string()
    .optional()
    .describe(
      'Report on one diagram, named by its id or its exact title, rather than the whole model. A name no diagram carries is refused.',
    ),
  section: z
    .enum(coverageSections)
    .optional()
    .describe(
      'List one part, paged with `offset`, rather than the summary: `perElement`, every element with its threat count; `drawing`, what makes the drawing hard to read. Left out, the result is the summary, with a row per diagram.',
    ),
  offset: listOffsetSchema('Rows'),
});

export type CoverageArguments = z.infer<typeof coverageArgumentsSchema>;

const openSeveritySchema = z.object({
  severity: severitySchema,
  count: z.int().nonnegative(),
});

const diagramCoverageSchema = z.object({
  id: z.string(),
  title: z.string(),
  elements: z.int().nonnegative(),
  open: z
    .int()
    .nonnegative()
    .describe(
      'The open threats on an element it draws. One on two diagrams counts on each.',
    ),
  drawingProblems: z.int().nonnegative(),
});

export const coverageResultSchema = readingSchema.extend({
  diagram: z
    .string()
    .optional()
    .describe('The diagram the result covers, as `diagram` named it.'),
  summary: z
    .object({
      elements: z
        .int()
        .nonnegative()
        .describe('The elements drawn on the diagrams covered.'),
      open: z
        .array(openSeveritySchema)
        .describe(
          'The open threats by severity: on the diagram where one is named, otherwise in the whole model. A severity with none is left out.',
        ),
      openOnNoDiagram: z
        .int()
        .positive()
        .optional()
        .describe(
          'How many of them name no element, so no diagram counts them. Left out where there is none, or a diagram is named.',
        ),
      drawingProblems: z.int().nonnegative(),
    })
    .describe('The totals, which every result carries.'),
  section: z.enum(coverageSections).optional(),
  diagrams: z
    .array(diagramCoverageSchema)
    .optional()
    .describe(
      'The summary of each diagram covered, where no section was asked for.',
    ),
  perElement: z
    .array(elementRowSchema)
    .optional()
    .describe(
      'Every element with its threat count, in the `perElement` section.',
    ),
  drawing: drawingChecksSchema
    .optional()
    .describe(
      'What makes a diagram hard to read, as the studio lays it out, checking each element by its bounding box, in the `drawing` section. A drawing problem is not an error: the file is valid, and the divergences report does not list these.',
    ),
  counts: searchCountsSchema.describe(
    'Where the listed rows stand in the whole list: the diagrams in the summary, or the rows of the section. A list that would pass the size limit stops early and carries `nextOffset`.',
  ),
});

export type CoverageResult = z.infer<typeof coverageResultSchema>;

/** Reports the threats recorded and the drawing problems, using the model's queries. */
export function coverage(
  workspace: ModelWorkspace,
  args: CoverageArguments,
): Result.Result<CoverageResult, readonly string[]> {
  return Result.flatMap(readNamed(workspace, args.file), (reading) =>
    coverageOf(reading, args),
  );
}

/** The coverage as the lines its text result carries. */
export function renderCoverage(result: CoverageResult): readonly string[] {
  return [
    ...renderReading(result),
    ...(result.diagram === undefined
      ? []
      : [`diagram: ${quotedForTerminal(result.diagram)}`]),
    ...summaryLines(result.summary),
    ...sectionLines(result),
    ...readOnLines(
      result.counts,
      result.section === undefined ? 'diagrams' : 'rows',
      `Call saer_report \`coverage\` with \`offset\` ${String(result.counts.nextOffset)} for the rest, or name a \`diagram\`.`,
    ),
  ];
}

/** The totals of a coverage result as the lines a text result carries. */
export function summaryLines({
  elements,
  open,
  openOnNoDiagram,
  drawingProblems,
}: CoverageResult['summary']): readonly string[] {
  const counts = open
    .map(({ severity, count }) => `${severity} ${String(count)}`)
    .join(', ');
  return [
    `elements drawn: ${String(elements)}`,
    `open threats by severity: ${counts === '' ? 'none' : counts}`,
    ...(openOnNoDiagram === undefined
      ? []
      : [
          `open threats on no element, in no diagram's count: ${String(openOnNoDiagram)}`,
        ]),
    `drawing problems: ${String(drawingProblems)}`,
  ];
}

function sectionLines(result: CoverageResult): readonly string[] {
  if (result.perElement !== undefined) {
    return [
      'threats recorded per element:',
      ...result.perElement.flatMap(renderElement),
    ];
  }
  if (result.drawing !== undefined) {
    return [
      'drawing problems listed:',
      ...problemsOf(result.drawing).map(
        (problem) =>
          `  diagram ${quotedForTerminal(problem.entry.diagram)}: ${problemText(problem)}`,
      ),
    ];
  }
  return [
    'diagrams (elements drawn, open threats, drawing problems):',
    ...(result.diagrams ?? []).map(
      (one) =>
        `  ${quotedForTerminal(one.id)}: ${escapedForTerminal(one.title)} (${String(one.elements)}, ${String(one.open)}, ${String(one.drawingProblems)})`,
    ),
    'saer_report `coverage` lists one part with `section`: perElement or drawing.',
  ];
}

/**
 * What one model reading covers, for a caller that has read the model
 * already, or the lines refusing a diagram name no diagram carries. A list
 * stops at `budget`, the read budget unless a caller shares it out.
 */
export function coverageOf(
  reading: ModelReading,
  args: Omit<CoverageArguments, 'file'>,
  budget: number = readBudget,
): Result.Result<CoverageResult, readonly string[]> {
  const { model } = reading;
  return Result.map(diagramsOf(model, args.diagram), (diagrams) => {
    const scope = covered(model, diagrams, args.diagram !== undefined);
    const base = {
      ...reportedReading(reading),
      ...(args.diagram === undefined ? {} : { diagram: args.diagram }),
      summary: scope.summary,
      ...(args.section === undefined ? {} : { section: args.section }),
    };
    if (args.section === 'perElement') {
      return budgetedPage(
        scope.rows,
        args.offset,
        Number.POSITIVE_INFINITY,
        (page): CoverageResult => ({
          ...base,
          perElement: [...page.rows],
          counts: page.counts,
        }),
        renderCoverage,
        budget,
      );
    }
    if (args.section === 'drawing') {
      return budgetedPage(
        scope.problems,
        args.offset,
        Number.POSITIVE_INFINITY,
        (page): CoverageResult => ({
          ...base,
          drawing: checksOf(page.rows),
          counts: page.counts,
        }),
        renderCoverage,
        budget,
      );
    }
    return budgetedPage(
      scope.diagrams,
      args.offset,
      Number.POSITIVE_INFINITY,
      (page): CoverageResult => ({
        ...base,
        diagrams: [...page.rows],
        counts: page.counts,
      }),
      renderCoverage,
      budget,
    );
  });
}

type Covered = {
  readonly summary: CoverageResult['summary'];
  readonly diagrams: readonly z.infer<typeof diagramCoverageSchema>[];
  readonly rows: readonly ElementRow[];
  readonly problems: readonly DrawingProblem[];
};

function covered(
  model: Model,
  diagrams: readonly Diagram[],
  scoped: boolean,
): Covered {
  const counts = threatCountByElement(model);
  const placed = elementsOnDiagrams(model, diagrams);
  const rows = placed.map((one) => elementRow(one, counts));
  const threats = scoped ? threatsOnDiagrams(model, diagrams) : model.threats;
  const onNoDiagram =
    openCount(model.threats) - openCount(threatsOnDiagrams(model, diagrams));
  const problems = problemsOf(
    drawingChecks({ ...model, diagrams: [...diagrams] }),
  );
  return {
    summary: {
      elements: rows.length,
      open: openGroups({ ...model, threats }),
      ...(onNoDiagram > 0 && !scoped ? { openOnNoDiagram: onNoDiagram } : {}),
      drawingProblems: problems.length,
    },
    diagrams: diagrams.map((diagram) => {
      const drawn = new Set<string>(
        diagram.placements.map(({ element }) => element),
      );
      return {
        id: diagram.id,
        title: diagram.title,
        elements: drawn.size,
        open: openCount(threatsOnDiagrams(model, [diagram])),
        drawingProblems: problems.filter(
          (problem) => problem.entry.diagram === diagram.id,
        ).length,
      };
    }),
    rows,
    problems,
  };
}

function openCount(threats: readonly Threat[]): number {
  return threats.filter(({ status }) => status === 'open').length;
}

function openGroups(model: Model): z.infer<typeof openSeveritySchema>[] {
  const grouped = openThreatsBySeverity(model);
  return severitySchema.options
    .map((severity: Severity) => ({
      severity,
      count: grouped[severity].length,
    }))
    .filter(({ count }) => count > 0);
}
