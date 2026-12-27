import type { NodeBox } from '@saerskriven/canvas';
import type { Locale } from '@saerskriven/i18n';
import {
  drawnElements,
  elementsById,
  reversed,
  isEmptyName,
  type Diagram,
  type DrawnElement,
  type DrawnFlow,
  type DrawnFlowEndpoint,
  type DrawnTrustBoundary,
  type Element,
  type ElementId,
  type Model,
  type Point,
} from '@saerskriven/model';
import { exportText, type ExportText } from '../messages/catalogues.js';
import { nameOfElement } from './element-names.js';
import { headingText } from './markdown-nodes.js';
import {
  mermaidGroups,
  type GroupBoundary,
  type GroupMember,
  type MermaidGroups,
} from './mermaid-groups.js';

/** Structural information the flowchart approximates or omits. */
export type MermaidNotes = {
  readonly boundaries: readonly string[];
  readonly references: readonly string[];
};

type Drawing = {
  readonly messages: ExportText;
  readonly everywhere: ReadonlyMap<ElementId, Element>;
  readonly nodes: ReadonlySet<ElementId>;
  readonly identifiers: Map<ElementId, string>;
};

type NodeElement = Exclude<DrawnElement, { kind: 'flow' | 'trust-boundary' }>;

type Line = GroupMember & { readonly line: string };

type Group = Line & GroupBoundary & { readonly name: string };

type Reference = Line & { readonly name: string };

const endSides = ['source', 'target'] as const;

/**
 * One diagram's Mermaid source and structural notes, without Markdown
 * framing. A trust boundary is a group around what the diagram draws in it or
 * the file lists in it, where {@link mermaidGroups} finds that it nests. A
 * flow end attached to an element the diagram does not place is drawn as a
 * reference to it.
 */
export function mermaidDiagram(
  model: Model,
  diagram: Diagram,
  locale: Locale,
): { readonly source: string; readonly notes: MermaidNotes } {
  const elements = drawnElements(model, diagram);
  const flows = elements.filter((element) => element.kind === 'flow');
  const drawing: Drawing = {
    messages: exportText(locale),
    everywhere: elementsById(model.elements),
    nodes: new Set(elements.filter(isNode).map(({ id }) => id)),
    identifiers: new Map(
      elements.map((element, index) => [element.id, `n${index}`]),
    ),
  };
  const references = referencesOf(flows, drawing);
  const drawn = elements.flatMap((element): (Group | Line)[] => {
    if (element.kind === 'trust-boundary') return [group(element, drawing)];
    return isNode(element) ? [node(element, drawing)] : [];
  });
  const ends = [
    ...flows.flatMap((flow) => freeEnds(flow, drawing)),
    ...references,
  ];
  const boundaries = drawn.filter(isGroup);
  const groups = mermaidGroups(
    boundaries,
    drawn.filter((one) => !isGroup(one)),
    ends,
  );
  const lines = [
    'flowchart LR',
    ...nested([...drawn, ...ends], groups),
    ...flows.map((flow) => flowLine(flow, drawing)),
  ];
  return {
    source: `${lines.join('\n')}\n`,
    notes: {
      boundaries: namesOf(boundaries.filter(({ id }) => !groups.shown.has(id))),
      references: namesOf(references),
    },
  };
}

function namesOf(named: readonly { readonly name: string }[]): string[] {
  return [...new Set(named.map(({ name: called }) => called))];
}

function isGroup(one: Group | Line): one is Group {
  return 'listed' in one;
}

function isNode(element: DrawnElement): element is NodeElement {
  return element.kind !== 'flow' && element.kind !== 'trust-boundary';
}

function nested(
  drawn: readonly (Group | Line)[],
  { shown, within }: MermaidGroups,
): string[] {
  const members = new Map<string | undefined, Line[]>();
  for (const one of drawn) {
    if (isGroup(one) && !shown.has(one.id)) continue;
    const around = within.get(one.id);
    const held = members.get(around);
    if (held === undefined) {
      members.set(around, [one]);
    } else {
      held.push(one);
    }
  }
  const lines: string[] = [];
  const stack: (Line | 'end')[] = reversed(members.get(undefined) ?? []);
  for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
    if (item === 'end') {
      lines.push('end');
    } else {
      lines.push(item.line);
      if (shown.has(item.id)) {
        stack.push('end');
        for (const member of reversed(members.get(item.id) ?? []))
          stack.push(member);
      }
    }
  }
  return lines;
}

function group(boundary: DrawnTrustBoundary, drawing: Drawing): Group {
  const { shape, containedElements = [] } = boundary;
  const id = identifier(boundary.id, drawing);
  return {
    id,
    line: `subgraph ${id}["${label(boundary, drawing)}"]`,
    name: name(boundary.id, drawing),
    listed: containedElements.flatMap(
      (element) => drawing.identifiers.get(element) ?? [],
    ),
    ...(shape.kind === 'box'
      ? { box: shape, points: cornersOf(shape) }
      : { points: shape.waypoints }),
  };
}

function cornersOf({ position, size }: NodeBox): readonly Point[] {
  return [
    position,
    { x: position.x + size.width, y: position.y + size.height },
  ];
}

const shapes = {
  actor: ['[', ']'],
  process: ['((', '))'],
  store: ['[(', ')]'],
  text: ['[', ']'],
} as const;

function node(element: NodeElement, drawing: Drawing): Line {
  const id = identifier(element.id, drawing);
  const value = label(element, drawing);
  const prefix =
    element.kind === 'text'
      ? `${escaped(drawing.messages.t('register.diagram-note'))}: `
      : '';
  const [open, close] = shapes[element.kind];
  return {
    id,
    line: `${id}${open}"${prefix}${value}"${close}`,
    points: cornersOf(element),
  };
}

function freeEnds(flow: DrawnFlow, drawing: Drawing): Line[] {
  return endSides.flatMap((side) => {
    const end = flow[side];
    if (end.kind !== 'free') return [];
    const id = endId(flow, side, drawing);
    const value = escaped(drawing.messages.t('register.diagram-free-endpoint'));
    return [{ id, line: `${id}["${value}"]`, points: [end.position] }];
  });
}

function referencesOf(
  flows: readonly DrawnFlow[],
  drawing: Drawing,
): Reference[] {
  const points = new Map<ElementId, Point[]>();
  for (const flow of flows) {
    for (const end of [flow.source, flow.target]) {
      if (end.kind === 'free' || isDrawn(end, drawing)) continue;
      const held = points.get(end.element) ?? [];
      points.set(end.element, held);
      if (end.kind === 'away') held.push(end.position);
    }
  }
  return [...points].map(([element, at]) => {
    const id = `ref_${identifier(element, drawing)}`;
    const called = name(element, drawing);
    const value = escaped(
      drawing.messages.t('register.diagram-reference', { label: called }),
    );
    return { id, line: `${id}["${value}"]`, points: at, name: called };
  });
}

function isDrawn(
  end: Exclude<DrawnFlowEndpoint, { kind: 'free' }>,
  { nodes }: Drawing,
): boolean {
  return end.kind === 'attached' && nodes.has(end.element);
}

function endId(
  flow: DrawnFlow,
  side: (typeof endSides)[number],
  drawing: Drawing,
): string {
  const end = flow[side];
  if (end.kind === 'free')
    return `free_${identifier(flow.id, drawing)}_${side}`;
  const id = identifier(end.element, drawing);
  return isDrawn(end, drawing) ? id : `ref_${id}`;
}

function flowLine(flow: DrawnFlow, drawing: Drawing): string {
  const [source, target] = endSides.map((side) => endId(flow, side, drawing));
  const arrow = flow.bidirectional ? '<-->' : '-->';
  const caption =
    isEmptyName(flow.name) && !flow.outOfScope
      ? ''
      : `|"${label(flow, drawing)}"|`;
  return `${source} ${arrow}${caption} ${target}`;
}

function identifier(id: ElementId, { identifiers }: Drawing): string {
  const held = identifiers.get(id);
  if (held !== undefined) return held;
  const generated = `n${identifiers.size}`;
  identifiers.set(id, generated);
  return generated;
}

function name(id: ElementId, { everywhere, messages }: Drawing): string {
  return headingText(nameOfElement(id, everywhere, messages));
}

function escaped(value: string): string {
  return Array.from(headingText(value), (character) =>
    /[\p{L}\p{N} ]/u.test(character)
      ? character
      : `#${character.codePointAt(0)};`,
  ).join('');
}

function label(element: DrawnElement, drawing: Drawing): string {
  const called = name(element.id, drawing);
  const value = element.kind === 'text' ? `${called}: ${element.text}` : called;
  return escaped(
    element.outOfScope
      ? drawing.messages.t('register.diagram-out-of-scope', { label: value })
      : value,
  );
}
