import { escapedForTerminal } from '@saerskriven/formats';
import {
  acceptedTextSchema,
  accentField,
  accentSchema,
  diagramIdSchema,
  diagramsOf,
  drawnElementSchema,
  elementIdSchema,
  elementKindSchema,
  elementOf,
  elementsById,
  firstDrawings,
  threatCountByElement,
  flowEndName,
  flowEnds,
  unlabelledFlow,
  type Diagram,
  type DiagramId,
  type DrawnElement,
  type DrawnFlowEndpoint,
  type Element,
  type ElementId,
  type Model,
  type Point,
  type Size,
} from '@saerskriven/model';
import { z } from 'zod';
import { boundaryReachAcross, boundaryReachRead } from './boundary-reach.js';
import {
  linkCount,
  linkCountSchema,
  renderLinks,
  renderTags,
  tagsField,
  tagsRowSchema,
} from './record-rows.js';

const elementContextSchema = z.object({
  diagram: diagramIdSchema
    .optional()
    .describe(
      "Given where the read covers more than one diagram. The diagram the row draws the element from: the first diagram drawing it that the read covers: the first the element is on, or the first of the diagrams a search's `diagram` filter keeps. Its accent, and in a detailed row its geometry, are the ones it has there.",
    ),
  diagrams: z
    .array(diagramIdSchema)
    .min(2)
    .optional()
    .describe(
      'Every diagram the element is on, in diagram order, where it is on more than one.',
    ),
  threats: z.int().nonnegative(),
  openThreats: z
    .int()
    .positive()
    .optional()
    .describe('How many of `threats` are open, where any is.'),
  namedFromEnds: acceptedTextSchema
    .optional()
    .describe(
      'For a flow left unlabelled, whose name is empty or white space alone: the flow named from its ends, such as "Flow from Shopper to Web shop".',
    ),
});

const outOfScopeSchema = z
  .literal(true)
  .optional()
  .describe('Given where the element is out of scope.');

const crossesSchema = z
  .array(elementIdSchema)
  .optional()
  .describe(
    'The trust boundaries a flow crosses on the diagrams the read covers, where it crosses any.',
  );

/**
 * A concise identity, scope, accent, tags, threat count and link count for an
 * element, and for a flow what it joins and how the data on it is protected.
 */
export const elementRowSchema = elementContextSchema.extend({
  id: elementIdSchema,
  kind: elementKindSchema,
  name: acceptedTextSchema,
  outOfScope: outOfScopeSchema,
  source: elementIdSchema
    .optional()
    .describe('The element a flow starts at. Left out where that end is free.'),
  target: elementIdSchema
    .optional()
    .describe('The element a flow ends at. Left out where that end is free.'),
  bidirectional: z
    .literal(true)
    .optional()
    .describe('Given where a flow runs both ways.'),
  protocol: acceptedTextSchema.optional(),
  isEncrypted: z.boolean().optional(),
  crosses: crossesSchema,
  accent: accentSchema
    .optional()
    .describe(
      'The accent key the element is drawn with on `diagram`, where it holds one there.',
    ),
  linkCount: linkCountSchema,
  tags: tagsRowSchema,
});

const [firstElementSchema, ...otherElementSchemas] = drawnElementSchema.options;

const detailContext = {
  ...elementContextSchema.shape,
  outOfScope: outOfScopeSchema,
  description: acceptedTextSchema
    .optional()
    .describe('Left out where it is empty, as `reasonOutOfScope` is.'),
  reasonOutOfScope: acceptedTextSchema.optional(),
  crosses: crossesSchema.describe(
    'On a row of a search, the trust boundaries a flow crosses on the diagrams it covers, where it crosses any. A read of one flow names them under `links` instead.',
  ),
};

/**
 * Detailed reads carry the complete model variant, including future model
 * fields, less a scope, a description or a reason with nothing to say. A
 * search adds what a flow `crosses`.
 */
export const elementDetailSchema = z.discriminatedUnion('kind', [
  firstElementSchema.extend(detailContext),
  ...otherElementSchemas.map((variant) => variant.extend(detailContext)),
]);

/** A full element with its diagrams and threat count. */
export type ElementDetail = z.infer<typeof elementDetailSchema>;

/** The concise fields used by search summaries and coverage reports. */
export type ElementRow = z.infer<typeof elementRowSchema>;

/** Search returns either a complete element or the concise row. */
export const elementResultSchema = z.union([
  elementDetailSchema,
  elementRowSchema,
]);

/** One end of a flow, as an edit names it and a drawing reports it. */
export const flowEndSchema = z.enum(['source', 'target']);

/**
 * One element as a diagram draws it, paired with that diagram, with whether
 * the read covers that one alone, with every diagram of the model the element
 * is on, with every element of the model by id, and with what says which trust
 * boundaries a flow crosses, worked out once for a read and only when asked.
 */
export type ElementOnDiagram = {
  readonly element: DrawnElement;
  readonly diagram: Diagram;
  readonly oneDiagram: boolean;
  readonly diagrams: readonly DiagramId[];
  readonly elements: ReadonlyMap<ElementId, Element>;
  readonly crosses: (flow: ElementId) => readonly ElementId[];
};

/**
 * Every element the given diagrams draw, once each, in diagram order. An
 * element on several of them is paired with the first that draws it.
 */
export function elementsOnDiagrams(
  model: Model,
  searched: readonly Diagram[],
): readonly ElementOnDiagram[] {
  const elements = elementsById(model.elements);
  const crosses = crossedBy(model, searched);
  return firstDrawings(model, searched).map(({ drawn, diagram }) => ({
    element: drawn,
    diagram,
    oneDiagram: searched.length === 1,
    diagrams: diagramsOf(model, drawn.id).map(({ id }) => id),
    elements,
    crosses,
  }));
}

function crossedBy(
  model: Model,
  searched: readonly Diagram[],
): (flow: ElementId) => readonly ElementId[] {
  let held: ReadonlyMap<ElementId, readonly ElementId[]> | undefined;
  return (flow) => {
    if (held === undefined) {
      const crossed = new Map<ElementId, ElementId[]>();
      const reach =
        searched.length < model.diagrams.length
          ? boundaryReachAcross(model, searched)
          : boundaryReachRead(model, searched, undefined);
      for (const [boundary, { crosses }] of reach) {
        for (const id of crosses) {
          crossed.set(id, [...(crossed.get(id) ?? []), boundary]);
        }
      }
      held = crossed;
    }
    return held.get(flow) ?? [];
  };
}

/** How many threats reference each element of a model, and how many of those are open. */
export type ThreatCounts = {
  readonly all: ReadonlyMap<string, number>;
  readonly open: ReadonlyMap<string, number>;
};

/** The {@link ThreatCounts} of `model`. */
export function threatCountsOf(model: Model): ThreatCounts {
  return {
    all: threatCountByElement(model),
    open: threatCountByElement({
      ...model,
      threats: model.threats.filter(({ status }) => status === 'open'),
    }),
  };
}

/** The identifying fields of one element, and its count in `counts`. */
export function elementRow(
  placed: ElementOnDiagram,
  counts: ThreatCounts,
): ElementRow {
  const { element, elements } = placed;
  return {
    id: element.id,
    ...drawnOn(placed),
    kind: element.kind,
    name: element.name,
    ...(element.outOfScope ? { outOfScope: true } : {}),
    ...flowFacts(placed),
    ...accentField(element),
    ...threatsOn(element, counts),
    ...namedFromEnds(element, elements),
    ...linkCount(element),
    ...tagsField(element),
  };
}

/** One element's whole record, geometry included, and its count in `counts`. */
export function elementDetail(
  placed: ElementOnDiagram,
  counts: ThreatCounts,
): ElementDetail {
  const { element, elements } = placed;
  const { outOfScope, description, reasonOutOfScope, ...recorded } = element;
  return {
    ...recorded,
    ...(outOfScope ? { outOfScope } : {}),
    ...(description === '' ? {} : { description }),
    ...(reasonOutOfScope === '' ? {} : { reasonOutOfScope }),
    ...drawnOn(placed),
    ...threatsOn(element, counts),
    ...namedFromEnds(element, elements),
  };
}

/** The trust boundaries a flow crosses, as a field to spread into a row, which any other element has none of. */
export function crossesField({
  element,
  crosses,
}: ElementOnDiagram): Pick<ElementRow, 'crosses'> {
  const crossed = element.kind === 'flow' ? crosses(element.id) : [];
  return crossed.length === 0 ? {} : { crosses: [...crossed] };
}

function drawnOn({
  diagram,
  oneDiagram,
  diagrams,
}: ElementOnDiagram): Pick<ElementRow, 'diagram' | 'diagrams'> {
  return {
    ...(oneDiagram ? {} : { diagram: diagram.id }),
    ...(diagrams.length > 1 ? { diagrams: [...diagrams] } : {}),
  };
}

function flowFacts(
  placed: ElementOnDiagram,
): Pick<
  ElementRow,
  'source' | 'target' | 'bidirectional' | 'protocol' | 'isEncrypted' | 'crosses'
> {
  const { element } = placed;
  if (element.kind !== 'flow') {
    return {};
  }
  const { source, target, bidirectional, protocol, isEncrypted } = element;
  return {
    ...(source.kind === 'free' ? {} : { source: source.element }),
    ...(target.kind === 'free' ? {} : { target: target.element }),
    ...(bidirectional ? { bidirectional } : {}),
    ...(protocol === undefined ? {} : { protocol }),
    ...(isEncrypted === undefined ? {} : { isEncrypted }),
    ...crossesField(placed),
  };
}

/** Text results retain a recorded fact that is false or empty, and empty relationship lists. */
export function renderElement(
  row: ElementDetail | ElementRow,
): readonly string[] {
  return [
    escapedForTerminal(
      `  ${row.id} (${headingFacts(row).join(', ')}): ${row.namedFromEnds ?? row.name}`,
    ),
    ...renderTags(row).map((line) => `    ${line}`),
    ...(isDetail(row)
      ? [
          ...detailLines(row).map((line) => `    ${escapedForTerminal(line)}`),
          ...renderLinks(row).map((line) => `    ${line}`),
        ]
      : []),
  ];
}

function isDetail(row: ElementDetail | ElementRow): row is ElementDetail {
  return 'position' in row || 'shape' in row || 'waypoints' in row;
}

const statedFacts: ReadonlySet<string> = new Set([
  'bidirectional',
  'protocol',
  'isEncrypted',
]);

const formattedFields = new Set<string>([
  ...elementRowSchema.keyof().options.filter((name) => !statedFacts.has(name)),
  'description',
  'reasonOutOfScope',
  'position',
  'size',
  'waypoints',
  'shape',
  'text',
  'links',
]);

function headingFacts(row: ElementDetail | ElementRow): readonly string[] {
  const others = (row.diagrams ?? []).filter((id) => id !== row.diagram);
  return [
    row.kind,
    ...(isDetail(row) || row.kind !== 'flow' ? [] : flowText(row)),
    ...(row.diagram === undefined ? [] : [`diagram ${row.diagram}`]),
    ...(others.length === 0
      ? []
      : [
          `${row.diagram === undefined ? 'on' : 'also on'} ${others.join(' and ')}`,
        ]),
    `threats ${String(row.threats)}`,
    ...(row.openThreats === undefined
      ? []
      : [`open ${String(row.openThreats)}`]),
    ...(row.accent === undefined ? [] : [`accent ${row.accent}`]),
    ...(row.outOfScope === true ? ['out of scope'] : []),
    ...('linkCount' in row && row.linkCount !== undefined
      ? [`links ${String(row.linkCount)}`]
      : []),
  ];
}

function flowText(row: ElementRow): readonly string[] {
  const { source = 'a free point', target = 'a free point' } = row;
  return [
    row.bidirectional === true
      ? `between ${source} and ${target}`
      : `from ${source} to ${target}`,
    ...(row.protocol === undefined
      ? []
      : [`protocol ${row.protocol === '' ? '""' : row.protocol}`]),
    ...(row.isEncrypted === undefined
      ? []
      : [row.isEncrypted ? 'encrypted' : 'not encrypted']),
    ...(row.crosses === undefined
      ? []
      : [`crosses ${row.crosses.join(' and ')}`]),
  ];
}

function detailLines(row: ElementDetail): readonly string[] {
  return [
    ...(row.description === undefined
      ? []
      : [`description: ${row.description}`]),
    ...(row.outOfScope === true || row.reasonOutOfScope !== undefined
      ? [`reason out of scope: ${row.reasonOutOfScope ?? ''}`]
      : []),
    ...(row.kind === 'text' && row.text.length > 0
      ? [`text: ${row.text}`]
      : []),
    ...geometryLines(row),
    ...(row.crosses === undefined
      ? []
      : [`crosses: ${row.crosses.join(' and ')}`]),
    ...Object.entries(row)
      .filter(
        ([key, value]) => !formattedFields.has(key) && value !== undefined,
      )
      .map(([key, value]) => `${key}: ${JSON.stringify(value)}`),
  ];
}

function geometryLines(row: ElementDetail): readonly string[] {
  if (row.kind === 'flow') {
    return [
      `source: ${renderEndpoint(row.source)}`,
      `target: ${renderEndpoint(row.target)}`,
      ...(row.waypoints.length === 0
        ? []
        : [`waypoints: ${renderPath(row.waypoints)}`]),
    ];
  }
  if (row.kind === 'trust-boundary') {
    return [
      row.shape.kind === 'box'
        ? `shape: box ${renderBox(row.shape.position, row.shape.size)}`
        : `shape: curve through ${renderPath(row.shape.waypoints)}`,
    ];
  }
  return [`box: ${renderBox(row.position, row.size)}`];
}

function namedFromEnds(
  element: DrawnElement,
  elements: ReadonlyMap<ElementId, Element>,
): { readonly namedFromEnds?: string } {
  const name = nameFromEnds(elementOf(element), elements);
  return name === undefined ? {} : { namedFromEnds: name };
}

function nameFromEnds(
  element: Element,
  elements: ReadonlyMap<ElementId, Element>,
): string | undefined {
  const flow = unlabelledFlow(element);
  if (flow === undefined) {
    return undefined;
  }
  const { source, target, bidirectional } = flowEnds(flow, elements);
  const from = flowEndName(source, 'a free point');
  const to = flowEndName(target, 'a free point');
  return bidirectional
    ? `Flow between ${from} and ${to}`
    : `Flow from ${from} to ${to}`;
}

/** An element's name on one line, a flow left unlabelled named from its ends, and nothing for any other element without one. */
export function shownName(
  element: Element,
  elements: ReadonlyMap<ElementId, Element>,
): string | undefined {
  const name = nameFromEnds(element, elements) ?? element.name;
  const shown = name.replace(/\s+/gu, ' ').trim();
  return shown === '' ? undefined : shown;
}

function threatsOn(
  element: DrawnElement,
  counts: ThreatCounts,
): Pick<ElementRow, 'threats' | 'openThreats'> {
  const open = counts.open.get(element.id) ?? 0;
  return {
    threats: counts.all.get(element.id) ?? 0,
    ...(open === 0 ? {} : { openThreats: open }),
  };
}

function renderEndpoint(endpoint: DrawnFlowEndpoint): string {
  if (endpoint.kind === 'attached') {
    return `element ${endpoint.element}${endpoint.side === undefined ? '' : ` on its ${endpoint.side}`}`;
  }
  return endpoint.kind === 'away'
    ? `element ${endpoint.element}, which another diagram draws, drawn at ${renderPoint(endpoint.position)}`
    : `free at ${renderPoint(endpoint.position)}`;
}

function renderBox(position: Point, size: Size): string {
  return `${renderPoint(position)} sized ${String(size.width)} by ${String(size.height)}`;
}

function renderPath(points: readonly Point[]): string {
  return points.map(renderPoint).join(' then ');
}

function renderPoint(point: Point): string {
  return `${String(point.x)},${String(point.y)}`;
}
