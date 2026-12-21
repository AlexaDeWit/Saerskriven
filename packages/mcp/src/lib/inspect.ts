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
import { defaultedFileSentence, fileArgumentSchema } from './path-arguments.js';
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

export const inspectDescription = [
  "Read model metadata, model-wide assumptions, totals, format divergences and the model's outline: one row per diagram with its elements by kind, its open and total threats and its elements shared with other diagrams. A list of divergences too long for one result stops early, and saer_validate reads on from where it stopped.",
  'Call first for an unread model. Quote its fresh `revision` in writes.',
  'Work through a large model from here: the outline, then one diagram with `diagram`, then one element with saer_get_element, and search with the exact filters of saer_search_elements and saer_search_threats. Do not read the model file whole: it passes 25,000 tokens at two systems.',
  "The outline is paged at 50 diagrams with `offset`. Name a `diagram`, by id or exact title, for that diagram's trust boundaries, each with how many elements it holds and how many flows cross it, paged with `offset` in its place.",
  'Use saer_search_records for all mitigations and assumptions, including unlinked records.',
  defaultedFileSentence,
  'Without a default or `file`, list candidate files under the root with no revision. Read-only.',
].join(' ');

export const inspectArgumentsSchema = fileArgumentSchema.extend({
  diagram: z
    .string()
    .optional()
    .describe(
      'Outline only this diagram, named by its id or its exact title, with its trust boundaries. Left out, every diagram is outlined without them.',
    ),
  offset: listOffsetSchema(
    'Diagrams of the outline, or with `diagram` its trust boundaries,',
  ),
});

export type InspectArguments = z.infer<typeof inspectArgumentsSchema>;

/** The most diagrams or trust boundaries one page of the outline holds. */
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
    .int()
    .nonnegative()
    .describe(
      'The elements the boundary holds on the diagram: drawn wholly inside its box, or listed under its containedElements. A curve holds only what it lists.',
    ),
  crosses: z
    .int()
    .nonnegative()
    .describe(
      'The flows that cross the boundary on the diagram: drawn with one end inside its box, through its box, or across its curve, or listed under its crossingFlows or their trustBoundaryIds.',
    ),
});

const totalsSchema = z.object({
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
        'What the format does not keep as designed, by the rows of docs/formats.md. saer_edit refuses a batch that adds one; saer_import converts the file to Saerskriven YAML, which keeps all. Absent where the format keeps all.',
      ),
    metadata: modelMetadataSchema,
    assumptions: z
      .array(conciseAssumptionSchema)
      .describe(
        'The assumptions that apply to the model, in model order, each counting its links in `linkCount`. saer_search_records with `response_format` `detailed` lists them.',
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
    totals: totalsSchema,
    divergences: z.array(divergenceSchema),
    divergenceCounts: searchCountsSchema.describe(
      'Where `divergences` stands in the whole list. A list that would pass the size limit stops early, and saer_validate reads on from `nextOffset`.',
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
): Result.Result<InspectResult, readonly string[]> {
  return args.file === undefined && workspace.defaultFile === undefined
    ? Result.succeed({ root: workspace.root, result: candidates(workspace) })
    : Result.flatMap(readNamed(workspace, args.file), (reading) =>
        Result.map(diagramsOf(reading.model, args.diagram), (named) =>
          inspectionOf(workspace.root, reading, args, named),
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
      metadata: model.metadata,
      assumptions: model.assumptions
        .filter(({ appliesToModel }) => appliesToModel)
        .map(conciseAssumption),
      ...(args.diagram === undefined ? {} : { diagram: args.diagram }),
      diagrams: outline.diagrams.map((diagram) =>
        summaryOf(diagram, model, drawnOn, byId),
      ),
      diagramCounts: outline.diagramCounts,
      ...outline.boundaries,
      totals: totalsOf(model, drawnOn),
      ...divergences,
    },
  });
  const none = pageAt(0, 0, 0);
  const divergences = budgetedPage(
    reading.divergences,
    0,
    Number.POSITIVE_INFINITY,
    (page) => ({ divergences: [...page.rows], divergenceCounts: page.counts }),
    (held) =>
      renderInspection(answer(held, { diagrams: [], diagramCounts: none })),
    readBudget / 2,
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
    );
  }
  const diagramCounts = pageAt(named.length, 0, named.length);
  const boundaries = named.flatMap((diagram) =>
    boundaryReachOn(diagram, model).map((reach) => ({
      diagram: diagram.id,
      id: reach.boundary,
      name: byId.get(reach.boundary)?.name ?? reach.boundary,
      shape: reach.shape,
      holds: reach.holds.length,
      crosses: reach.crosses.length,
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
  );
}

function notKeptBy(format: FormatName): Pick<Inspected, 'notKept'> {
  const features = featuresNotKept(capabilitiesOf(format));
  return features.length === 0 ? {} : { notKept: [...features] };
}

function pageAt(
  matched: number,
  offset: number,
  returned: number,
): SearchCounts {
  return { matched, offset, returned, truncated: false };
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

function totalsOf(
  model: Model,
  drawnOn: ReadonlyMap<ElementId, number>,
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
          `not kept as designed: ${reading.notKept.join(', ')} (saer_edit refuses a batch that adds one; saer_import converts the file to Saerskriven YAML, which keeps all)`,
        ]),
    `title: ${escapedForTerminal(reading.metadata.title)}`,
    `owner: ${escapedForTerminal(reading.metadata.owner)}`,
    ...(reading.metadata.description.length === 0
      ? []
      : [`description: ${escapedForTerminal(reading.metadata.description)}`]),
    `contributors: ${quotedList(reading.metadata.contributors)}`,
    'assumptions that apply to the model:',
    ...reading.assumptions.flatMap((assumption) =>
      renderAssumptionLines(assumption).map((line) => `  ${line}`),
    ),
    `totals: ${countList(reading.totals)}`,
    'diagrams:',
    ...reading.diagrams.map(diagramLine),
    ...readOnLines(
      reading.diagramCounts,
      'diagrams',
      `Call saer_inspect with \`offset\` ${String(reading.diagramCounts.nextOffset)} for the rest, or name a \`diagram\` for its trust boundaries.`,
    ),
    ...(reading.boundaries === undefined
      ? []
      : [
          'trust boundaries:',
          ...reading.boundaries.map(boundaryLine),
          ...(reading.boundaryCounts === undefined
            ? []
            : readOnLines(
                reading.boundaryCounts,
                'trust boundaries',
                `Call saer_inspect with this \`diagram\` and \`offset\` ${String(reading.boundaryCounts.nextOffset)} for the rest.`,
              )),
        ]),
    'divergences:',
    ...(reading.divergenceCounts.matched === reading.divergenceCounts.returned
      ? [renderDivergences(reading.divergences)]
      : divergenceLines(reading.divergences)),
    ...readOnLines(
      reading.divergenceCounts,
      'divergences',
      `Call saer_validate with \`offset\` ${String(reading.divergenceCounts.nextOffset)} for the rest.`,
    ),
  ];
}

function diagramLine(diagram: z.infer<typeof diagramSummarySchema>): string {
  const { kinds } = diagram;
  return `  ${quotedForTerminal(diagram.id)}: ${escapedForTerminal(diagram.title)} (elements ${String(diagram.elements)}: actors ${String(kinds.actors)}, processes ${String(kinds.processes)}, stores ${String(kinds.stores)}, flows ${String(kinds.flows)}, boundaries ${String(kinds.boundaries)}, notes ${String(kinds.notes)}; threats ${String(diagram.threats)}, open ${String(diagram.openThreats)}; shared ${String(diagram.shared)})`;
}

function boundaryLine(boundary: z.infer<typeof boundarySummarySchema>): string {
  return `  ${quotedForTerminal(boundary.id)} on ${quotedForTerminal(boundary.diagram)}: ${escapedForTerminal(boundary.name)} (${boundary.shape}, holds ${String(boundary.holds)}, crosses ${String(boundary.crosses)})`;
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

function countList(totals: z.infer<typeof totalsSchema>): string {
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
