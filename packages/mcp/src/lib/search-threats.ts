import {
  elementIdSchema,
  recordsLinkedTo,
  severitySchema,
  taggedThreats,
  threatStatusSchema,
  threatsOnDiagrams,
  type Model,
  type Threat,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { reachOfBoundary } from './boundary-reach.js';
import { defaultedFileSentence } from './path-arguments.js';
import {
  readNamed,
  readingSchema,
  renderReading,
  reportedReading,
  type ModelReading,
} from './reading.js';
import {
  diagramsOf,
  budgetedPage,
  matchesQuery,
  renderCounts,
  responseFormatSchema,
  searchArgumentsSchema,
  searchCountsSchema,
  searchLimits,
} from './search.js';
import {
  categoryName,
  flagsDescription,
  renderThreat,
  threatDetail,
  threatDetailSchema,
  threatRow,
} from './threat-rows.js';
import type { ModelWorkspace } from './workspace.js';

export const searchThreatsArgumentsSchema = searchArgumentsSchema.extend({
  status: threatStatusSchema
    .optional()
    .describe(
      'Keep only threats in this status. `open` is the threat nobody has dispositioned yet. Left out, threats in every status are matched.',
    ),
  severity: severitySchema
    .optional()
    .describe(
      'Keep only threats of this severity. `undecided` is a state of its own rather than a missing value, so it has to be asked for by name.',
    ),
  category: z
    .string()
    .optional()
    .describe(
      'Keep only threats of this category, written as a result names it: the methodology and the category joined by a slash, such as `STRIDE/tampering`, or the methodology name and category of a custom one. Compared without case against the whole pair.',
    ),
  diagram: z
    .string()
    .optional()
    .describe(
      'Keep only threats that reference an element drawn on this diagram, named by its id or its exact title. A threat attached to no element is on no diagram, whether or not it applies to the model. A name no diagram carries is refused.',
    ),
  element: z
    .string()
    .optional()
    .describe(
      'Keep only threats that reference this element id. Find an id with saer_search_elements. An id no element carries matches nothing rather than being refused.',
    ),
  elements: z
    .array(elementIdSchema)
    .optional()
    .describe(
      'Keep only threats that reference any of these exact element ids, in one call.',
    ),
  tag: z
    .string()
    .optional()
    .describe(
      'Keep only threats that carry this tag or reference an element that carries it, matched exactly, case included. A tag nothing carries matches nothing.',
    ),
  within: elementIdSchema
    .optional()
    .describe(
      'Keep only threats that reference an element this trust boundary holds, by its exact id: drawn wholly inside its box on a searched diagram, or listed under its containedElements, which with `diagram` counts only where that diagram draws it. An id that is no trust boundary matches nothing.',
    ),
});

export type SearchThreatsArguments = z.infer<
  typeof searchThreatsArgumentsSchema
>;

export const searchThreatsResultSchema = readingSchema.extend({
  counts: searchCountsSchema,
  response_format: responseFormatSchema,
  threats: z.array(threatDetailSchema),
});

export type SearchThreatsResult = z.infer<typeof searchThreatsResultSchema>;

export const searchThreatsDescription = [
  'Find recorded threats in register order: number, id, title, status, severity, category, element ids, model-wide applicability and flags.',
  defaultedFileSentence,
  flagsDescription,
  'Use saer_get_threat for a complete threat with linked records, or saer_coverage for analysis gaps.',
  'Filters combine: `status`, `severity`, `category`, `diagram`, `element`, `elements`, `tag`, kept where the threat or an element it references carries it, and `within`, a trust boundary whose held elements the threats reference. `query` searches threat title and description plus linked mitigation titles and prose, as a substring.',
  'Rows list tags. `concise` omits record prose and counts links in `linkCount`. `detailed` adds threat descriptions, links and linked mitigations and assumptions. Filter before requesting details.',
  'Read-only. Threat numbers remain unique and stable while their threats exist.',
].join(' ');

/** Apply all filters together without changing register order. */
export function searchThreats(
  workspace: ModelWorkspace,
  args: SearchThreatsArguments,
): Result.Result<SearchThreatsResult, readonly string[]> {
  return Result.flatMap(readNamed(workspace, args.file), (reading) =>
    Result.map(diagramsOf(reading.model, args.diagram), (diagrams) =>
      found(
        reading,
        args.diagram === undefined
          ? reading.model.threats
          : threatsOnDiagrams(reading.model, diagrams),
        args,
        heldWithin(reading.model, args, diagrams),
      ),
    ),
  );
}

/** The matching threats as the lines its text result carries. */
export function renderThreatSearch(
  result: SearchThreatsResult,
): readonly string[] {
  return [
    ...renderReading(result),
    ...renderCounts(result.counts, result.response_format, narrowing),
    'threats:',
    ...result.threats.flatMap(renderThreat),
  ];
}

const narrowing = [
  '`status`',
  '`severity`',
  '`category`',
  '`diagram`',
  '`element`',
  '`elements`',
  '`tag`',
  '`within`',
  '`query`',
];

function heldWithin(
  model: Model,
  args: SearchThreatsArguments,
  diagrams: Model['diagrams'],
): ReadonlySet<string> | undefined {
  return args.within === undefined
    ? undefined
    : new Set(
        reachOfBoundary(
          model,
          args.within,
          diagrams,
          args.diagram === undefined ? 'everywhere' : 'drawn',
        )?.holds ?? [],
      );
}

function found(
  reading: ModelReading,
  candidates: readonly Threat[],
  args: SearchThreatsArguments,
  within: ReadonlySet<string> | undefined,
): SearchThreatsResult {
  const tagged =
    args.tag === undefined
      ? candidates
      : taggedThreats(candidates, reading.model.elements, args.tag);
  return budgetedPage(
    tagged.filter((threat) => keeps(threat, reading.model, args, within)),
    args.offset,
    searchLimits[args.response_format],
    (page) => ({
      ...reportedReading(reading),
      counts: page.counts,
      response_format: args.response_format,
      threats: page.rows.map((threat) =>
        args.response_format === 'detailed'
          ? threatDetail(threat, reading.model)
          : threatRow(threat, reading.model),
      ),
    }),
    renderThreatSearch,
  );
}

function keeps(
  threat: Threat,
  model: Model,
  args: SearchThreatsArguments,
  within: ReadonlySet<string> | undefined,
): boolean {
  return (
    (args.status === undefined || threat.status === args.status) &&
    (args.severity === undefined || threat.severity === args.severity) &&
    (args.category === undefined ||
      categoryName(threat.category).toLowerCase() ===
        args.category.toLowerCase()) &&
    (args.element === undefined ||
      threat.elements.some((element) => element === args.element)) &&
    (args.elements === undefined ||
      threat.elements.some((element) =>
        args.elements?.some((id) => id === element),
      )) &&
    (within === undefined ||
      threat.elements.some((element) => within.has(element))) &&
    matchesQuery(args.query, [
      threat.title,
      threat.description,
      ...recordsLinkedTo(model.mitigations, threat.id).flatMap(
        ({ title, prose }) => [title, prose],
      ),
    ])
  );
}
