import {
  capabilitiesOf,
  divergenceLines,
  divergenceSchema,
  escapedForTerminal,
  featuresNotKept,
  modelFeatureSchema,
  quotedForTerminal,
  renderDivergences,
  type FormatName,
} from '@saerskriven/formats';
import {
  acceptedTextSchema,
  diagramIdSchema,
  elementIdSchema,
  elementsById,
  modelMetadataSchema,
  threatsOnDiagrams,
  type Diagram,
  type Element,
  type ElementId,
  type Model,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { divergenceOutputSchema } from './divergence-output.js';
import { readBudget } from './budget.js';
import { boundaryReachOn } from './boundary-reach.js';
import { candidateFiles } from './candidates.js';
import { fileArgumentSchema } from './path-arguments.js';
import {
  quotedList,
  readNamed,
  readingSchema,
  renderReading,
  reportedReading,
  type ModelReading,
} from './reading.js';
import {
  conciseAssumption,
  conciseAssumptionSchema,
  renderAssumptionLines,
} from './record-rows.js';
import {
  budgetedPage,
  diagramsOf,
  listOffsetSchema,
  readOnLines,
  searchCountsSchema,
  type SearchCounts,
} from './search.js';
import type { ModelWorkspace } from './workspace.js';

export const inspectArgumentsSchema = fileArgumentSchema.extend({
  diagram: z
    .string()
    .optional()
    .describe(
      'Outline only this diagram, by id or exact title, with its trust boundaries.',
    ),
  offset: listOffsetSchema(
    'Diagrams of the outline, or with `diagram` its trust boundaries,',
  ),
});

export type InspectArguments = z.infer<typeof inspectArgumentsSchema>;

/**
 * The most diagrams or trust boundaries one page of the outline holds, and the
 * most ids it lists of what one boundary holds or of what crosses it.
 */
export const outlineLimit = 50;

const kindCountsSchema = z.object({
  actors: z.int().nonnegative(),
  processes: z.int().nonnegative(),
  stores: z.int().nonnegative(),
  flows: z.int().nonnegative(),
  boundaries: z.int().nonnegative(),
  notes: z.int().nonnegative(),
});

const diagramSummarySchema = z.object({
  id: diagramIdSchema,
  title: acceptedTextSchema,
  elements: z.int().nonnegative(),
  kinds: kindCountsSchema.describe('The elements the diagram draws, by kind.'),
  threats: z.int().nonnegative(),
  openThreats: z
    .int()
    .nonnegative()
    .describe('The threats attached to the diagram whose status is open.'),
  shared: z
    .int()
    .nonnegative()
    .describe('The elements of the diagram that another diagram draws too.'),
});

const boundarySummarySchema = z.object({
  diagram: diagramIdSchema,
  id: elementIdSchema,
  name: acceptedTextSchema,
  shape: z.enum(['box', 'curve']),
  holds: z
    .array(elementIdSchema)
    .describe(
      'What the boundary holds on the diagram, flows included, at most 50: drawn wholly inside its box, or listed under its containedElements. A curve holds only what it lists.',
    ),
  holdsCount: z
    .int()
    .positive()
    .optional()
    .describe('How many it holds, where `holds` lists fewer.'),
  crosses: z
    .array(elementIdSchema)
    .describe(
      'The flows that cross the boundary on the diagram, at most 50: drawn with one end inside its box, through its box, or across its curve, or listed under its crossingFlows or their trustBoundaryIds.',
    ),
  crossesCount: z
    .int()
    .positive()
    .optional()
    .describe('How many flows cross it, where `crosses` lists fewer.'),
});

/** How many of each record a model holds. */
export const totalsSchema = z.object({
  diagrams: z.int().nonnegative(),
  elements: z.int().nonnegative(),
  sharedElements: z
    .int()
    .nonnegative()
    .describe(
      'The elements on more than one diagram, which the element count of each of those diagrams includes.',
    ),
  threats: z.int().nonnegative(),
  mitigations: z.int().nonnegative(),
  assumptions: z.int().nonnegative(),
});

const inspectedSchema = z
  .object({ kind: z.literal('inspected') })
  .extend(readingSchema.shape)
  .extend({
    notKept: z
      .array(modelFeatureSchema)
      .optional()
      .describe(
        'What the format does not keep as designed, by the rows of docs/formats.md. saer_change refuses a batch that adds one; saer_new `import` converts the file to Saerskriven YAML, which keeps all. Absent where the format keeps all.',
      ),
    metadata: modelMetadataSchema
      .partial()
      .required({ title: true })
      .describe('The title alone where the call named a diagram.'),
    assumptions: z
      .array(conciseAssumptionSchema)
      .optional()
      .describe(
        'The assumptions that apply to the model, in model order, where the call named no diagram, each counting its links in `linkCount`. saer_find `records` with `response_format` `detailed` lists them.',
      ),
    diagram: z
      .string()
      .optional()
      .describe('The diagram the call named, where it named one.'),
    diagrams: z.array(diagramSummarySchema),
    diagramCounts: searchCountsSchema.describe(
      'Where `diagrams` stands in the outline: the offset to read on from where it stopped.',
    ),
    boundaries: z
      .array(boundarySummarySchema)
      .optional()
      .describe(
        "The named diagram's trust boundaries, in the order it draws them.",
      ),
    boundaryCounts: searchCountsSchema
      .optional()
      .describe(
        'Where `boundaries` stands among the named diagram’s trust boundaries.',
      ),
    totals: totalsSchema
      .optional()
      .describe('The counts of the model, where the call named no diagram.'),
    divergences: z.array(divergenceSchema),
    divergenceCounts: searchCountsSchema.describe(
      'Where `divergences` stands in the whole list. A list that would pass the size limit stops early, and saer_report `divergences` reads on from `nextOffset`.',
    ),
  });

const candidatesSchema = z.object({
  kind: z.literal('candidates'),
  files: z.array(z.string()),
  truncated: z.boolean(),
});

/** Nest the result union to keep the advertised JSON Schema root an object. */
export const inspectResultSchema = z.object({
  root: z.string(),
  result: z.discriminatedUnion('kind', [inspectedSchema, candidatesSchema]),
});

/** {@link inspectResultSchema} as the tool advertises it. */
export const inspectOutputSchema = z.object({
  root: z.string(),
  result: z.discriminatedUnion('kind', [
    inspectedSchema.extend({ divergences: z.array(divergenceOutputSchema) }),
    candidatesSchema,
  ]),
});

export type InspectResult = z.infer<typeof inspectResultSchema>;

/**
 * What a model file holds, or the candidates to name where the call named no
 * file and the server carries no default.
 */
export function inspect(
  workspace: ModelWorkspace,
  args: InspectArguments,
  budget: number = readBudget,
): Result.Result<InspectResult, readonly string[]> {
  return args.file === undefined && workspace.defaultFile === undefined
    ? Result.succeed({ root: workspace.root, result: candidates(workspace) })
    : Result.flatMap(readNamed(workspace, args.file), (reading) =>
        Result.map(diagramsOf(reading.model, args.diagram), (named) =>
          inspectionOf(workspace.root, reading, args, named, budget),
        ),
      );
}

/** The inspection as the lines its text result carries. */
export function renderInspection(inspection: InspectResult): readonly string[] {
  return inspection.result.kind === 'candidates'
    ? renderCandidates(inspection.result)
    : renderModel(inspection.result);
}

function candidates(
  workspace: ModelWorkspace,
): z.infer<typeof candidatesSchema> {
  const listing = candidateFiles(workspace);
  return {
    kind: 'candidates',
    files: [...listing.files],
    truncated: listing.truncated,
  };
}

type Inspected = z.infer<typeof inspectedSchema>;

type Outline = {
  readonly diagrams: readonly Diagram[];
  readonly diagramCounts: SearchCounts;
  readonly boundaries?: Pick<Inspected, 'boundaries' | 'boundaryCounts'>;
};

function inspectionOf(
  root: string,
  reading: ModelReading,
  args: InspectArguments,
  named: readonly Diagram[],
  budget: number,
): InspectResult {
  const { model } = reading;
  const drawnOn = diagramCountByElement(model);
  const byId = elementsById(model.elements);
  const answer = (
    divergences: Pick<Inspected, 'divergences' | 'divergenceCounts'>,
    outline: Outline,
  ): InspectResult => ({
    root,
    result: {
      kind: 'inspected',
      ...reportedReading(reading),
      ...notKeptBy(reading.format),
      ...(args.diagram === undefined
        ? {
            metadata: model.metadata,
            assumptions: model.assumptions
              .filter(({ appliesToModel }) => appliesToModel)
              .map(conciseAssumption),
            totals: totalsOf(model, drawnOn),
          }
        : {
            metadata: { title: model.metadata.title },
            diagram: args.diagram,
          }),
      diagrams: outline.diagrams.map((diagram) =>
        summaryOf(diagram, model, drawnOn, byId),
      ),
      diagramCounts: outline.diagramCounts,
      ...outline.boundaries,
      ...divergences,
    },
  });
  const divergences = budgetedPage(
    reading.divergences,
    0,
    Number.POSITIVE_INFINITY,
    (page) => ({ divergences: [...page.rows], divergenceCounts: page.counts }),
    (held) =>
      renderInspection(
        answer(held, { diagrams: [], diagramCounts: { matched: 0 } }),
      ),
    budget / 2,
  );
  if (args.diagram === undefined) {
    return budgetedPage(
      model.diagrams,
      args.offset,
      outlineLimit,
      (page) =>
        answer(divergences, {
          diagrams: page.rows,
          diagramCounts: page.counts,
        }),
      renderInspection,
      budget,
    );
  }
  const diagramCounts = { matched: named.length };
  const boundaries = named.flatMap((diagram) =>
    boundaryReachOn(diagram, model).map((reach) => ({
      diagram: diagram.id,
      id: reach.boundary,
      name: byId.get(reach.boundary)?.name ?? reach.boundary,
      shape: reach.shape,
      holds: reach.holds.slice(0, outlineLimit),
      ...(reach.holds.length > outlineLimit
        ? { holdsCount: reach.holds.length }
        : {}),
      crosses: reach.crosses.slice(0, outlineLimit),
      ...(reach.crosses.length > outlineLimit
        ? { crossesCount: reach.crosses.length }
        : {}),
    })),
  );
  return budgetedPage(
    boundaries,
    args.offset,
    outlineLimit,
    (page) =>
      answer(divergences, {
        diagrams: named,
        diagramCounts,
        boundaries: { boundaries: [...page.rows], boundaryCounts: page.counts },
      }),
    renderInspection,
    budget,
  );
}

function notKeptBy(format: FormatName): Pick<Inspected, 'notKept'> {
  const features = featuresNotKept(capabilitiesOf(format));
  return features.length === 0 ? {} : { notKept: [...features] };
}

function diagramCountByElement(model: Model): ReadonlyMap<ElementId, number> {
  const counts = new Map<ElementId, number>();
  for (const diagram of model.diagrams) {
    for (const id of new Set(
      diagram.placements.map(({ element }) => element),
    )) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

function summaryOf(
  diagram: Diagram,
  model: Model,
  drawnOn: ReadonlyMap<ElementId, number>,
  byId: ReadonlyMap<ElementId, Element>,
): z.infer<typeof diagramSummarySchema> {
  const threats = threatsOnDiagrams(model, [diagram]);
  const kinds = diagram.placements.map(
    ({ element }) => byId.get(element)?.kind,
  );
  const count = (kind: Element['kind']) =>
    kinds.filter((one) => one === kind).length;
  return {
    id: diagram.id,
    title: diagram.title,
    elements: diagram.placements.length,
    kinds: {
      actors: count('actor'),
      processes: count('process'),
      stores: count('store'),
      flows: count('flow'),
      boundaries: count('trust-boundary'),
      notes: count('text'),
    },
    threats: threats.length,
    openThreats: threats.filter(({ status }) => status === 'open').length,
    shared: diagram.placements.filter(
      ({ element }) => (drawnOn.get(element) ?? 0) > 1,
    ).length,
  };
}

/** The {@link totalsSchema} counts of `model`. */
export function totalsOf(
  model: Model,
  drawnOn: ReadonlyMap<ElementId, number> = diagramCountByElement(model),
): z.infer<typeof totalsSchema> {
  return {
    diagrams: model.diagrams.length,
    elements: model.elements.length,
    sharedElements: model.elements.filter(
      ({ id }) => (drawnOn.get(id) ?? 0) > 1,
    ).length,
    threats: model.threats.length,
    mitigations: model.mitigations.length,
    assumptions: model.assumptions.length,
  };
}

function renderModel(
  reading: z.infer<typeof inspectedSchema>,
): readonly string[] {
  return [
    ...renderReading(reading),
    ...(reading.notKept === undefined
      ? []
      : [
          `not kept as designed: ${reading.notKept.join(', ')} (saer_change refuses a batch that adds one; saer_new \`import\` converts the file to Saerskriven YAML, which keeps all)`,
        ]),
    ...metadataLines(reading.metadata),
    ...(reading.assumptions === undefined
      ? []
      : [
          'assumptions that apply to the model:',
          ...reading.assumptions.flatMap((assumption) =>
            renderAssumptionLines(assumption).map((line) => `  ${line}`),
          ),
        ]),
    ...(reading.totals === undefined
      ? []
      : [`totals: ${countList(reading.totals)}`]),
    'diagrams:',
    ...reading.diagrams.map(diagramLine),
    ...readOnLines(
      reading.diagramCounts,
      'diagrams',
      `Call saer_overview with \`offset\` ${String(reading.diagramCounts.nextOffset)} for the rest, or name a \`diagram\` for its trust boundaries.`,
    ),
    ...(reading.boundaries === undefined
      ? []
      : [
          'trust boundaries:',
          ...reading.boundaries.flatMap(boundaryLines),
          ...(reading.boundaryCounts === undefined
            ? []
            : readOnLines(
                reading.boundaryCounts,
                'trust boundaries',
                `Call saer_overview with this \`diagram\` and \`offset\` ${String(reading.boundaryCounts.nextOffset)} for the rest.`,
              )),
        ]),
    'divergences:',
    ...(reading.divergenceCounts.returned === undefined
      ? [renderDivergences(reading.divergences)]
      : divergenceLines(reading.divergences)),
    ...readOnLines(
      reading.divergenceCounts,
      'divergences',
      `Call saer_report \`divergences\` with \`offset\` ${String(reading.divergenceCounts.nextOffset)} for the rest.`,
    ),
  ];
}

function diagramLine(diagram: z.infer<typeof diagramSummarySchema>): string {
  const { kinds } = diagram;
  return `  ${quotedForTerminal(diagram.id)}: ${escapedForTerminal(diagram.title)} (elements ${String(diagram.elements)}: actors ${String(kinds.actors)}, processes ${String(kinds.processes)}, stores ${String(kinds.stores)}, flows ${String(kinds.flows)}, boundaries ${String(kinds.boundaries)}, notes ${String(kinds.notes)}; threats ${String(diagram.threats)}, open ${String(diagram.openThreats)}; shared ${String(diagram.shared)})`;
}

function boundaryLines(
  boundary: z.infer<typeof boundarySummarySchema>,
): readonly string[] {
  return [
    `  ${quotedForTerminal(boundary.id)} on ${quotedForTerminal(boundary.diagram)}: ${escapedForTerminal(boundary.name)} (${boundary.shape})`,
    `    holds: ${listedOf(boundary.holds, boundary.holdsCount)}`,
    `    crossed by: ${listedOf(boundary.crosses, boundary.crossesCount)}`,
  ];
}

function listedOf(ids: readonly string[], count: number | undefined): string {
  return count === undefined
    ? quotedList(ids)
    : `${quotedList(ids)} (${String(ids.length)} of ${String(count)}, saer_get reads the rest)`;
}

function metadataLines(
  metadata: z.infer<typeof inspectedSchema>['metadata'],
): readonly string[] {
  const { title, owner, description, contributors } = metadata;
  return [
    `title: ${escapedForTerminal(title)}`,
    ...(owner === undefined ? [] : [`owner: ${escapedForTerminal(owner)}`]),
    ...(description === undefined || description.length === 0
      ? []
      : [`description: ${escapedForTerminal(description)}`]),
    ...(contributors === undefined
      ? []
      : [`contributors: ${quotedList(contributors)}`]),
  ];
}

function renderCandidates(
  listing: z.infer<typeof candidatesSchema>,
): readonly string[] {
  return [
    'No file was named and this server carries no default, so these are the model files under the root:',
    ...listing.files.map((file) => `  ${escapedForTerminal(file)}`),
    ...(listing.truncated
      ? ['The listing stopped at its limit and is not the whole root.']
      : []),
  ];
}

/** {@link totalsSchema} counts in one line. */
export function countList(totals: z.infer<typeof totalsSchema>): string {
  const shared =
    totals.sharedElements === 0
      ? ''
      : ` (${String(totals.sharedElements)} on more than one diagram)`;
  return [
    `diagrams ${String(totals.diagrams)}`,
    `elements ${String(totals.elements)}${shared}`,
    `threats ${String(totals.threats)}`,
    `mitigations ${String(totals.mitigations)}`,
    `assumptions ${String(totals.assumptions)}`,
  ].join(', ');
}
