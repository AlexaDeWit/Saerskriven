import { escapedForTerminal, quotedForTerminal } from '@saerskriven/formats';
import {
  acceptedTextSchema,
  assumptionSchema,
  elementIdSchema,
  elementKindSchema,
  elementsById,
  placementOn,
  threatCountByElement,
  type DrawnElement,
  type Element,
  type ElementId,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { readBudget } from './budget.js';
import {
  boundaryReachAcross,
  everyBoundaryReach,
  type BoundaryReach,
} from './boundary-reach.js';
import {
  elementDetail,
  elementDetailSchema,
  elementsOnDiagrams,
  renderElement,
  type ElementOnDiagram,
} from './element-rows.js';
import {
  endElement,
  endpointsOf,
  flowsOf,
  namedElement,
} from './neighbourhood.js';
import { defaultedFileSentence, fileArgumentSchema } from './path-arguments.js';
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
  type SearchCounts,
} from './search.js';
import { renderAssumptionLines } from './record-rows.js';
import { renderThreat, threatDetailSchema, threatRow } from './threat-rows.js';
import type { ModelWorkspace } from './workspace.js';

/** The most elements `depth` 2 lists beyond the element's neighbours. */
export const beyondLimit = 50;

/** The most links or threats one page of a neighbourhood holds. */
export const neighbourhoodLimit = 50;

export const getElementArgumentsSchema = fileArgumentSchema.extend({
  element: z
    .string()
    .describe(
      'The element to read, named by its id or its exact name. An id is tried first.',
    ),
  diagram: z
    .string()
    .optional()
    .describe(
      'Keep the neighbourhood to this diagram, named by its id or its exact title: the flows and trust boundaries drawn there, and only what the file lists that it draws. Left out, every diagram counts, with everything the file lists.',
    ),
  depth: z
    .union([z.literal(1), z.literal(2)])
    .optional()
    .describe(
      "1, the default, reads the element and what touches it. 2 adds the ids and names of its neighbours' neighbours, at most 50.",
    ),
  offset: listOffsetSchema('Links of the neighbourhood'),
});

export type GetElementArguments = z.infer<typeof getElementArgumentsSchema>;

const endSchema = z.object({
  id: elementIdSchema,
  name: acceptedTextSchema,
  kind: elementKindSchema,
});

const linkSchema = z.discriminatedUnion('relation', [
  z.object({
    relation: z.literal('flow'),
    id: elementIdSchema,
    name: acceptedTextSchema,
    direction: z
      .enum(['in', 'out', 'both'])
      .describe(
        'Which way the flow runs for the element: into it, out of it, or both ways.',
      ),
    other: endSchema
      .optional()
      .describe("The flow's other end. Left out where that end is free."),
    protocol: acceptedTextSchema.optional(),
    isEncrypted: z.boolean().optional(),
    crosses: z
      .array(elementIdSchema)
      .describe('The trust boundaries the flow crosses.'),
  }),
  z.object({
    relation: z.literal('end'),
    end: z.enum(['source', 'target']),
    other: endSchema
      .optional()
      .describe('The element the end attaches to. Left out for a free end.'),
  }),
  z.object({
    relation: z
      .enum(['holds', 'crossedBy', 'crosses'])
      .describe(
        'For a trust boundary, an element it holds or a flow that crosses it. For a flow, a trust boundary it crosses.',
      ),
    id: elementIdSchema,
    name: acceptedTextSchema,
    kind: elementKindSchema,
  }),
]);

type Link = z.infer<typeof linkSchema>;

const nameSchema = z.object({ id: elementIdSchema, name: acceptedTextSchema });

export const getElementResultSchema = readingSchema.extend({
  element: elementDetailSchema,
  boundaries: z
    .array(nameSchema)
    .describe('The trust boundaries that hold the element.'),
  links: z
    .array(linkSchema)
    .describe(
      "What touches the element: the flows into and out of an actor, process, store or note; a flow's two ends and the boundaries it crosses; what a trust boundary holds and the flows that cross it.",
    ),
  counts: searchCountsSchema.describe(
    'Where `links` stands among them: the offset to read on from where it stopped.',
  ),
  threats: z.array(threatDetailSchema),
  threatCounts: searchCountsSchema.describe(
    'Where `threats` stands among the threats on the element. saer_search_threats with `element` reads on.',
  ),
  assumptions: z
    .array(assumptionSchema)
    .describe('The assumptions linking the element, in model order.'),
  assumptionCounts: searchCountsSchema.describe(
    'Where `assumptions` stands among the assumptions linking the element. saer_search_records with `element` reads on.',
  ),
  beyond: z
    .array(nameSchema)
    .optional()
    .describe(
      "With `depth` 2, the elements one flow beyond the element's neighbours, at most 50.",
    ),
  beyondCount: z
    .int()
    .nonnegative()
    .optional()
    .describe('How many elements lie that far, where `beyond` lists fewer.'),
});

export type GetElementResult = z.infer<typeof getElementResultSchema>;

export const getElementDescription = [
  'Read one element of a Saerskriven threat model with its neighbourhood: its whole record with any links to pages outside the model and its tags, the trust boundaries that hold it, what touches it, the threats on it and the assumptions linking it.',
  "For an actor, process, store or note, each flow in or out with its direction, the other end's id, name and kind, its protocol and encryption and the boundaries it crosses. For a flow, its two ends and the boundaries it crosses. For a trust boundary, what it holds and the flows that cross it.",
  '`depth` 2 adds the ids and names of the neighbours of its neighbours, at most 50. `diagram` keeps the neighbourhood to one diagram. Links are paged with `offset`.',
  'Use this once you know which element you mean, after saer_inspect or saer_search_elements. It answers in one call what paging detailed searches answers in many.',
  defaultedFileSentence,
  'This tool never writes.',
].join(' ');

/** One element and its neighbourhood, or the lines saying why there is none. */
export function getElement(
  workspace: ModelWorkspace,
  args: GetElementArguments,
): Result.Result<GetElementResult, readonly string[]> {
  return Result.flatMap(readNamed(workspace, args.file), (reading) =>
    Result.flatMap(diagramsOf(reading.model, args.diagram), (diagrams) => {
      const placed = elementsOnDiagrams(reading.model, diagrams);
      return Result.map(
        Result.mapError(namedElement(placed, args.element), (why) =>
          unnamed(why, args),
        ),
        (chosen) => neighbourhood(reading, chosen, placed, diagrams, args),
      );
    }),
  );
}

/** The element and its neighbourhood as the lines its text result carries. */
export function renderElementRecord(
  result: GetElementResult,
): readonly string[] {
  return [
    ...renderReading(result),
    'element:',
    ...renderElement(result.element),
    `held by: ${result.boundaries.length === 0 ? 'no trust boundary' : result.boundaries.map(named).join(', ')}`,
    'links:',
    ...result.links.map(renderLink),
    ...readOnLines(
      result.counts,
      'links',
      `Call saer_get_element with \`offset\` ${String(result.counts.nextOffset)} for the rest.`,
    ),
    ...(result.threats.length === 0
      ? ['threats: none']
      : ['threats:', ...result.threats.flatMap(renderThreat)]),
    ...readOnLines(
      result.threatCounts,
      'threats',
      `Call saer_search_threats with \`element\` ${quotedForTerminal(result.element.id)} and \`offset\` ${String(result.threatCounts.nextOffset)} for the rest.`,
    ),
    ...(result.assumptions.length === 0
      ? ['assumptions: none']
      : [
          'assumptions:',
          ...result.assumptions.flatMap((assumption) =>
            renderAssumptionLines(assumption).map((line) => `  ${line}`),
          ),
        ]),
    ...readOnLines(
      result.assumptionCounts,
      'assumptions',
      `Call saer_search_records with \`element\` ${quotedForTerminal(result.element.id)} and \`offset\` ${String(result.assumptionCounts.nextOffset)} for the rest.`,
    ),
    ...(result.beyond === undefined
      ? []
      : [
          `beyond: ${result.beyond.length === 0 ? 'none' : result.beyond.map(named).join(', ')}`,
          ...(result.beyondCount !== undefined &&
          result.beyondCount > result.beyond.length
            ? [
                `beyond: ${String(result.beyond.length)} of ${String(result.beyondCount)}. Read one of them with saer_get_element for more.`,
              ]
            : []),
        ]),
  ];
}

function unnamed(
  why: 'none' | 'shared',
  args: GetElementArguments,
): readonly string[] {
  const where =
    args.diagram === undefined
      ? ''
      : ` on diagram ${quotedForTerminal(args.diagram)}`;
  return why === 'none'
    ? [
        `The model holds no element${where} with the id or the name ${quotedForTerminal(args.element)}.`,
        'Find one with saer_search_elements.',
      ]
    : [
        `More than one element${where} is named ${quotedForTerminal(args.element)}.`,
        'Name one by its id, which saer_search_elements gives.',
      ];
}

function neighbourhood(
  reading: ModelReading,
  chosen: ElementOnDiagram,
  placed: readonly ElementOnDiagram[],
  searched: ModelReading['model']['diagrams'],
  args: GetElementArguments,
): GetElementResult {
  const { model } = reading;
  const byId = elementsById(model.elements);
  const id = chosen.element.id;
  const touched = [
    id,
    ...flowsOf(chosen, placed).map(({ element }) => element.id),
  ];
  const laid = searched.filter((diagram) =>
    touched.some((one) => placementOn(diagram, one) !== undefined),
  );
  const reach: Reach =
    args.diagram === undefined
      ? everyBoundaryReach(model, laid)
      : boundaryReachAcross(model, laid);
  const boundaries = [...reach]
    .filter(([, one]) => one.holds.includes(id))
    .map(([boundary]) => nameOf(boundary, byId));
  const crossing = (flow: ElementId) =>
    [...reach]
      .filter(([, one]) => one.crosses.includes(flow))
      .map(([boundary]) => boundary);
  const links = linksOf(chosen, placed, reach, crossing, byId);
  const onIt = model.threats.filter((threat) => threat.elements.includes(id));
  const linking = model.assumptions.filter((assumption) =>
    assumption.elements.includes(id),
  );
  const beyond =
    args.depth === 2 ? beyondOf(chosen, placed, reach, byId) : undefined;
  const answer = (
    records: Pick<
      GetElementResult,
      'threats' | 'threatCounts' | 'assumptions' | 'assumptionCounts'
    >,
    page: { readonly rows: readonly Link[]; readonly counts: SearchCounts },
  ): GetElementResult => ({
    ...reportedReading(reading),
    element: elementDetail(chosen, threatCountByElement(model)),
    boundaries,
    links: [...page.rows],
    counts: page.counts,
    ...records,
    ...(beyond === undefined
      ? {}
      : {
          beyond: beyond.slice(0, beyondLimit),
          beyondCount: beyond.length,
        }),
  });
  const noLinks = {
    rows: [],
    counts: { matched: 0, offset: 0, returned: 0, truncated: false },
  };
  const noRows = { matched: 0, offset: 0, returned: 0, truncated: false };
  const assumptions = budgetedPage(
    linking,
    0,
    neighbourhoodLimit,
    (page) => ({
      assumptions: [...page.rows],
      assumptionCounts: page.counts,
    }),
    (held) =>
      renderElementRecord(
        answer({ threats: [], threatCounts: noRows, ...held }, noLinks),
      ),
    readBudget / 4,
  );
  const threats = budgetedPage(
    onIt,
    0,
    neighbourhoodLimit,
    (page) => ({
      threats: page.rows.map((threat) => threatRow(threat, model)),
      threatCounts: page.counts,
    }),
    (held) => renderElementRecord(answer({ ...held, ...assumptions }, noLinks)),
    readBudget / 2,
  );
  return budgetedPage(
    links,
    args.offset,
    neighbourhoodLimit,
    (page) => answer({ ...threats, ...assumptions }, page),
    renderElementRecord,
  );
}

type Reach = ReadonlyMap<ElementId, Pick<BoundaryReach, 'holds' | 'crosses'>>;

function linksOf(
  chosen: ElementOnDiagram,
  placed: readonly ElementOnDiagram[],
  reach: Reach,
  crossing: (flow: ElementId) => readonly ElementId[],
  byId: ReadonlyMap<ElementId, Element>,
): readonly Link[] {
  const { element } = chosen;
  if (element.kind === 'flow') {
    return [
      endLink('source', element, byId),
      endLink('target', element, byId),
      ...memberLinks('crosses', crossing(element.id), byId),
    ];
  }
  if (element.kind === 'trust-boundary') {
    const own = reach.get(element.id);
    return [
      ...memberLinks('holds', own?.holds ?? [], byId),
      ...memberLinks('crossedBy', own?.crosses ?? [], byId),
    ];
  }
  return flowsOf(chosen, placed).flatMap(({ element: flow }) =>
    flow.kind === 'flow'
      ? [flowLink(flow, element.id, crossing(flow.id), byId)]
      : [],
  );
}

function flowLink(
  flow: Extract<DrawnElement, { readonly kind: 'flow' }>,
  from: ElementId,
  crosses: readonly ElementId[],
  byId: ReadonlyMap<ElementId, Element>,
): Link {
  const outgoing = endElement(flow.source) === from;
  const otherEnd = endElement(outgoing ? flow.target : flow.source);
  const other = otherEnd === undefined ? undefined : byId.get(otherEnd);
  return {
    relation: 'flow',
    id: flow.id,
    name: flow.name,
    direction: flow.bidirectional ? 'both' : outgoing ? 'out' : 'in',
    ...(other === undefined
      ? {}
      : { other: { id: other.id, name: other.name, kind: other.kind } }),
    ...(flow.protocol === undefined ? {} : { protocol: flow.protocol }),
    ...(flow.isEncrypted === undefined
      ? {}
      : { isEncrypted: flow.isEncrypted }),
    crosses: [...crosses],
  };
}

function endLink(
  end: 'source' | 'target',
  flow: Extract<DrawnElement, { readonly kind: 'flow' }>,
  byId: ReadonlyMap<ElementId, Element>,
): Link {
  const attached = endElement(flow[end]);
  const other = attached === undefined ? undefined : byId.get(attached);
  return {
    relation: 'end',
    end,
    ...(other === undefined
      ? {}
      : { other: { id: other.id, name: other.name, kind: other.kind } }),
  };
}

function memberLinks(
  relation: 'holds' | 'crossedBy' | 'crosses',
  ids: readonly ElementId[],
  byId: ReadonlyMap<ElementId, Element>,
): readonly Link[] {
  return ids.flatMap((id) => {
    const element = byId.get(id);
    return element === undefined
      ? []
      : [{ relation, id, name: element.name, kind: element.kind }];
  });
}

function beyondOf(
  chosen: ElementOnDiagram,
  placed: readonly ElementOnDiagram[],
  reach: Reach,
  byId: ReadonlyMap<ElementId, Element>,
): readonly z.infer<typeof nameSchema>[] {
  const flows = placed.map(({ element }) => endpointsOf(element));
  const neighboursOf = (id: ElementId) =>
    flows
      .filter((ends) => ends.includes(id))
      .flatMap((ends) => ends.filter((end) => end !== id));
  const { element } = chosen;
  const near = new Set(
    element.kind === 'flow'
      ? endpointsOf(element)
      : element.kind === 'trust-boundary'
        ? (reach.get(element.id)?.holds ?? []).filter(
            (id) => byId.get(id)?.kind !== 'flow',
          )
        : neighboursOf(element.id),
  );
  const far = new Set(
    [...near]
      .flatMap(neighboursOf)
      .filter((id) => id !== chosen.element.id && !near.has(id)),
  );
  return [...far].map((id) => nameOf(id, byId));
}

function nameOf(
  id: ElementId,
  byId: ReadonlyMap<ElementId, Element>,
): z.infer<typeof nameSchema> {
  return { id, name: byId.get(id)?.name ?? id };
}

function named({ id, name }: z.infer<typeof nameSchema>): string {
  return `${quotedForTerminal(id)} ${escapedForTerminal(name)}`;
}

function renderLink(link: Link): string {
  if (link.relation === 'end') {
    return `  ${link.end}: ${endText(link.other)}`;
  }
  if (link.relation !== 'flow') {
    return `  ${link.relation === 'crossedBy' ? 'crossed by' : link.relation} ${quotedForTerminal(link.id)} (${link.kind}) ${escapedForTerminal(link.name)}`;
  }
  const facts = [
    ...(link.protocol === undefined
      ? []
      : [`protocol ${escapedForTerminal(link.protocol)}`]),
    ...(link.isEncrypted === undefined
      ? []
      : [link.isEncrypted ? 'encrypted' : 'not encrypted']),
    ...(link.crosses.length === 0
      ? []
      : [`crosses ${link.crosses.map(quotedForTerminal).join(', ')}`]),
  ];
  return `  ${link.direction} ${quotedForTerminal(link.id)} ${escapedForTerminal(link.name)}, ${towardsOf[link.direction]} ${endText(link.other)}${facts.length === 0 ? '' : ` (${facts.join(', ')})`}`;
}

const towardsOf = { in: 'from', out: 'to', both: 'with' } as const;

function endText(other: z.infer<typeof endSchema> | undefined): string {
  return other === undefined
    ? 'a free point'
    : `${quotedForTerminal(other.id)} (${other.kind}) ${escapedForTerminal(other.name)}`;
}
