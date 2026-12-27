import { escapedForTerminal, quotedForTerminal } from '@saerskriven/formats';
import {
  elementsWithoutThreats,
  openThreatsBySeverity,
  severitySchema,
  threatCountByElement,
  threatsOnDiagrams,
  type Diagram,
  type Model,
  type Severity,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import {
  drawingChecks,
  drawingChecksSchema,
  renderDrawingChecks,
  type DrawingChecks,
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

export const coverageSections = [
  'unanalyzed',
  'perElement',
  'drawing',
] as const;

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
      'List one part, paged with `offset`, rather than the summary: `unanalyzed`, the elements no threat references; `perElement`, every element with its threat count; `drawing`, what makes the drawing hard to read. Left out, the result is the summary, with a row per diagram.',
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
  unanalyzed: z.int().nonnegative(),
  open: z.int().nonnegative(),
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
      unanalyzed: z
        .int()
        .nonnegative()
        .describe('How many of them no threat references.'),
      open: z
        .array(openSeveritySchema)
        .describe(
          'The open threats by severity: on the diagram where one is named, otherwise in the whole model. A severity with none is left out.',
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
  unanalyzed: z
    .array(elementRowSchema)
    .optional()
    .describe(
      'The elements no threat references, in the `unanalyzed` section.',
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

/** Reports threat coverage using the model's queries, independently of recorded security properties. */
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
    `elements drawn: ${String(result.summary.elements)}, with no threat recorded: ${String(result.summary.unanalyzed)}`,
    openThreatsLine(result.summary.open),
    `drawing problems: ${String(result.summary.drawingProblems)}`,
    ...sectionLines(result),
    ...readOnLines(
      result.counts,
      result.section === undefined ? 'diagrams' : 'rows',
      `Call saer_report \`coverage\` with \`offset\` ${String(result.counts.nextOffset)} for the rest, or name a \`diagram\`.`,
    ),
  ];
}

/** The open threats counted by severity, as the line a text result carries. */
export function openThreatsLine(
  open: CoverageResult['summary']['open'],
): string {
  return `open threats by severity: ${
    open.length === 0
      ? 'none'
      : open
          .map(({ severity, count }) => `${severity} ${String(count)}`)
          .join(', ')
  }`;
}

function sectionLines(result: CoverageResult): readonly string[] {
  if (result.unanalyzed !== undefined) {
    return [
      'elements with no threat recorded:',
      ...result.unanalyzed.flatMap(renderElement),
    ];
  }
  if (result.perElement !== undefined) {
    return [
      'threats recorded per element:',
      ...result.perElement.flatMap(renderElement),
    ];
  }
  if (result.drawing !== undefined) {
    const [, ...lines] = renderDrawingChecks(result.drawing);
    return ['drawing problems listed:', ...lines];
  }
  return [
    'diagrams (elements drawn, with no threat, open threats, drawing problems):',
    ...(result.diagrams ?? []).map(
      (one) =>
        `  ${quotedForTerminal(one.id)}: ${escapedForTerminal(one.title)} (${String(one.elements)}, ${String(one.unanalyzed)}, ${String(one.open)}, ${String(one.drawingProblems)})`,
    ),
    'saer_report `coverage` lists one part with `section`: unanalyzed, perElement or drawing.',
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
    if (args.section === 'unanalyzed') {
      return budgetedPage(
        scope.unanalyzedRows,
        args.offset,
        Number.POSITIVE_INFINITY,
        (page): CoverageResult => ({
          ...base,
          unanalyzed: [...page.rows],
          counts: page.counts,
        }),
        renderCoverage,
        budget,
      );
    }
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
        problemsOf(scope.drawing),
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
  readonly unanalyzedRows: readonly ElementRow[];
  readonly drawing: DrawingChecks;
};

function covered(
  model: Model,
  diagrams: readonly Diagram[],
  scoped: boolean,
): Covered {
  const counts = threatCountByElement(model);
  const unanalyzed = new Set<string>(
    elementsWithoutThreats(model).map((element) => element.id),
  );
  const drawing = drawingChecks({ ...model, diagrams: [...diagrams] });
  const placed = elementsOnDiagrams(model, diagrams);
  const rows = placed.map((one) => elementRow(one, counts));
  const unanalyzedRows = rows.filter((row) => unanalyzed.has(row.id));
  const threats = scoped ? threatsOnDiagrams(model, diagrams) : model.threats;
  const problems = problemsOf(drawing);
  return {
    summary: {
      elements: rows.length,
      unanalyzed: unanalyzedRows.length,
      open: openGroups({ ...model, threats }),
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
        unanalyzed: [...drawn].filter((id) => unanalyzed.has(id)).length,
        open: threatsOnDiagrams(model, [diagram]).filter(
          (threat) => threat.status === 'open',
        ).length,
        drawingProblems: problems.filter(
          (problem) => problem.entry.diagram === diagram.id,
        ).length,
      };
    }),
    rows,
    unanalyzedRows,
    drawing,
  };
}

type DrawingProblem =
  | {
      readonly kind: 'overlapping';
      readonly entry: DrawingChecks['overlapping'][number];
    }
  | {
      readonly kind: 'crossed';
      readonly entry: DrawingChecks['crossed'][number];
    }
  | {
      readonly kind: 'outside';
      readonly entry: DrawingChecks['outside'][number];
    }
  | {
      readonly kind: 'flowCrossings';
      readonly entry: DrawingChecks['flowCrossings'][number];
    }
  | {
      readonly kind: 'labelOverlaps';
      readonly entry: DrawingChecks['labelOverlaps'][number];
    };

/** Every drawing problem of `checks`, in the order a report lists them. */
export function problemsOf(checks: DrawingChecks): readonly DrawingProblem[] {
  return [
    ...checks.overlapping.map((entry): DrawingProblem => ({
      kind: 'overlapping',
      entry,
    })),
    ...checks.crossed.map((entry): DrawingProblem => ({
      kind: 'crossed',
      entry,
    })),
    ...checks.outside.map((entry): DrawingProblem => ({
      kind: 'outside',
      entry,
    })),
    ...checks.flowCrossings.map((entry): DrawingProblem => ({
      kind: 'flowCrossings',
      entry,
    })),
    ...checks.labelOverlaps.map((entry): DrawingProblem => ({
      kind: 'labelOverlaps',
      entry,
    })),
  ];
}

function checksOf(problems: readonly DrawingProblem[]): DrawingChecks {
  return {
    overlapping: problems.flatMap((problem) =>
      problem.kind === 'overlapping' ? [problem.entry] : [],
    ),
    crossed: problems.flatMap((problem) =>
      problem.kind === 'crossed' ? [problem.entry] : [],
    ),
    outside: problems.flatMap((problem) =>
      problem.kind === 'outside' ? [problem.entry] : [],
    ),
    flowCrossings: problems.flatMap((problem) =>
      problem.kind === 'flowCrossings' ? [problem.entry] : [],
    ),
    labelOverlaps: problems.flatMap((problem) =>
      problem.kind === 'labelOverlaps' ? [problem.entry] : [],
    ),
  };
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
