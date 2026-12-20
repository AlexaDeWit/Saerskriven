import {
  elementIdSchema,
  elementKindSchema,
  tagsOf,
  threatCountByElement,
  type ElementId,
  type Model,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { reachOfBoundary } from './boundary-reach.js';
import {
  elementDetail,
  elementResultSchema,
  elementRow,
  elementsOnDiagrams,
  renderElement,
  type ElementOnDiagram,
} from './element-rows.js';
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
  type ResponseFormat,
  searchLimits,
} from './search.js';
import type { ModelWorkspace } from './workspace.js';

export const searchElementsArgumentsSchema = searchArgumentsSchema.extend({
  element: elementIdSchema
    .optional()
    .describe(
      'Keep only this exact element id, including when other elements refer to it.',
    ),
  diagram: z
    .string()
    .optional()
    .describe(
      'Keep only elements of this diagram, named by its id or its exact title. Left out, every diagram of the model is searched.',
    ),
  kind: elementKindSchema
    .optional()
    .describe(
      'Keep only elements of this kind. `flow` is data in motion, `trust-boundary` a line across which trust changes, and `text` a note on the canvas that carries no threats.',
    ),
  elements: z
    .array(elementIdSchema)
    .optional()
    .describe('Keep only these exact element ids, in one call.'),
  tag: z
    .string()
    .optional()
    .describe(
      'Keep only elements that carry this tag, matched exactly, case included. A tag no element carries matches nothing.',
    ),
  touches: elementIdSchema
    .optional()
    .describe(
      'Keep only the flows with an end on this exact element id: what flows into and out of it.',
    ),
  within: elementIdSchema
    .optional()
    .describe(
      'Keep only the elements this trust boundary holds, by its exact id: drawn wholly inside its box on a searched diagram, or listed under its containedElements, which with `diagram` counts only where that diagram draws it. A curve holds only what it lists. An id that is no trust boundary matches nothing.',
    ),
  crosses: elementIdSchema
    .optional()
    .describe(
      'Keep only the flows that cross this trust boundary, by its exact id: drawn with one end inside its box, through its box, or across its curve, on a searched diagram, or listed under its crossingFlows or their trustBoundaryIds, which with `diagram` counts only where that diagram draws it. An id that is no trust boundary matches nothing.',
    ),
});

export type SearchElementsArguments = z.infer<
  typeof searchElementsArgumentsSchema
>;

export const searchElementsResultSchema = readingSchema.extend({
  counts: searchCountsSchema,
  response_format: responseFormatSchema,
  elements: z.array(elementResultSchema),
});

export type SearchElementsResult = z.infer<typeof searchElementsResultSchema>;

export const searchElementsDescription = [
  'Find actors, processes, stores, flows, trust boundaries and canvas notes. Returns ids, diagram membership, kind, name, scope, optional accent, tags and recorded threat counts.',
  defaultedFileSentence,
  'Use element ids to search threats or attach new threats, and saer_get_element to read one with what touches it. Use saer_coverage for analysis gaps.',
  'An element shared by diagrams appears once, using the first searched diagram. Select `diagram` by id or exact title for its geometry and accent.',
  '`query` searches ids, names, descriptions, note text, protocol, privilege level and declared relationship ids, as a substring. For structure, use the exact filters: `elements` for several ids, `tag` for the elements carrying a tag, `touches` for the flows into and out of an element, `within` for what a trust boundary holds and `crosses` for the flows crossing it.',
  '`concise` returns identifying fields and counts links in `linkCount`. `detailed` adds the complete element, geometry, links, flow direction, scope reason, security facts and boundary relationships. Absent optional fields mean unrecorded, distinct from false, empty text and empty lists. Use `element` for an exact id.',
  'Read-only. Threat counts include all recorded threats, regardless of status.',
].join(' ');

/** Return matching elements, including those with no threats. */
export function searchElements(
  workspace: ModelWorkspace,
  args: SearchElementsArguments,
): Result.Result<SearchElementsResult, readonly string[]> {
  return Result.flatMap(readNamed(workspace, args.file), (reading) =>
    found(reading, args),
  );
}

/** The matching elements as the lines its text result carries. */
export function renderElementSearch(
  result: SearchElementsResult,
): readonly string[] {
  return [
    ...renderReading(result),
    ...renderCounts(result.counts, result.response_format, narrowing),
    'elements:',
    ...result.elements.flatMap(renderElement),
  ];
}

const narrowing = [
  '`element`',
  '`elements`',
  '`diagram`',
  '`kind`',
  '`tag`',
  '`touches`',
  '`within`',
  '`crosses`',
  '`query`',
];

function found(
  reading: ModelReading,
  args: SearchElementsArguments,
): Result.Result<SearchElementsResult, readonly string[]> {
  return Result.map(
    searched(reading.model, args),
    (placed): SearchElementsResult => {
      const counts = threatCountByElement(reading.model);
      return budgetedPage(
        placed,
        args.offset,
        searchLimits[args.response_format],
        (page) => ({
          ...reportedReading(reading),
          counts: page.counts,
          response_format: args.response_format,
          elements: page.rows.map((one) =>
            rowOf(one, counts, args.response_format),
          ),
        }),
        renderElementSearch,
      );
    },
  );
}

function searched(
  model: Model,
  args: SearchElementsArguments,
): Result.Result<readonly ElementOnDiagram[], readonly string[]> {
  return Result.map(diagramsOf(model, args.diagram), (diagrams) => {
    const structure = structureOf(model, args, diagrams);
    return elementsOnDiagrams(model, diagrams).filter((placed) =>
      keeps(placed, args, structure),
    );
  });
}

type Structure = {
  readonly within: ReadonlySet<string> | undefined;
  readonly crosses: ReadonlySet<string> | undefined;
};

function structureOf(
  model: Model,
  args: SearchElementsArguments,
  diagrams: Model['diagrams'],
): Structure {
  const reached = (boundary: ElementId | undefined) =>
    boundary === undefined
      ? undefined
      : reachOfBoundary(
          model,
          boundary,
          diagrams,
          args.diagram === undefined ? 'everywhere' : 'drawn',
        );
  const within = reached(args.within);
  const crosses = reached(args.crosses);
  return {
    within:
      args.within === undefined ? undefined : new Set(within?.holds ?? []),
    crosses:
      args.crosses === undefined ? undefined : new Set(crosses?.crosses ?? []),
  };
}

function keeps(
  { element }: ElementOnDiagram,
  args: SearchElementsArguments,
  structure: Structure,
): boolean {
  return (
    (args.element === undefined || element.id === args.element) &&
    (args.elements === undefined ||
      args.elements.some((id) => id === element.id)) &&
    (args.kind === undefined || element.kind === args.kind) &&
    (args.tag === undefined || tagsOf(element).includes(args.tag)) &&
    (args.touches === undefined ||
      (element.kind === 'flow' &&
        [element.source, element.target].some(
          (end) => end.kind !== 'free' && end.element === args.touches,
        ))) &&
    (structure.within === undefined || structure.within.has(element.id)) &&
    (structure.crosses === undefined || structure.crosses.has(element.id)) &&
    matchesQuery(args.query, [
      element.id,
      element.name,
      element.description,
      element.kind === 'text' ? element.text : '',
      element.kind === 'process' ? (element.privilegeLevel ?? '') : '',
      element.kind === 'flow' ? (element.protocol ?? '') : '',
      ...(element.kind === 'flow' ? (element.trustBoundaryIds ?? []) : []),
      ...(element.kind === 'trust-boundary'
        ? [
            ...(element.containedElements ?? []),
            ...(element.crossingFlows ?? []),
          ]
        : []),
    ])
  );
}

function rowOf(
  placed: ElementOnDiagram,
  counts: ReadonlyMap<string, number>,
  format: ResponseFormat,
): z.infer<typeof elementResultSchema> {
  return format === 'detailed'
    ? elementDetail(placed, counts)
    : elementRow(placed, counts);
}
