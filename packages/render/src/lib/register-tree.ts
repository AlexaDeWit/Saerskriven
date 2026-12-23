import type { Locale } from '@saerskriven/i18n';
import {
  diagramsOf,
  elementsById,
  flowEndName,
  flowEnds,
  inNumberOrder,
  isEmptyName,
  linkHost,
  linksOf,
  recordsLinkedTo,
  taggedThreats,
  tagsOf,
  threatFlags,
  unlabelledFlow,
  type Assumption,
  type Element,
  type ElementId,
  type Link as RecordLink,
  type Mitigation,
  type Model,
  type Threat,
} from '@saerskriven/model';
import type {
  BlockContent,
  DefinitionContent,
  Heading,
  Html,
  Link,
  List,
  ListItem,
  Nodes,
  Parents,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Table,
  TableCell,
  TableRow,
  Text,
} from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { exportText, type ExportText } from '../messages/catalogues.js';
import {
  boundedDepth,
  heading,
  headingText,
  paragraph,
  text,
} from './markdown-nodes.js';
import type { RegisterBadge } from './register-badges.js';
import type { RegisterOptions } from './register-options.js';
import {
  badgeLabel,
  categoryLabel,
  renderTerms,
  type RenderTerms,
} from './terms.js';

declare module 'mdast' {
  interface TextData {
    readonly registerBadge?: RegisterBadge;
  }

  interface HeadingData {
    readonly registerTarget?: string;
  }

  interface HtmlData {
    readonly registerTarget?: true;
  }

  interface LinkData {
    readonly registerTarget?: string;
    readonly recordLink?: true;
  }

  interface ListData {
    readonly registerFacts?: true;
  }

  interface TableData {
    readonly registerOverview?: true;
  }

  interface ParagraphData {
    readonly registerLead?: true;
  }
}

/**
 * The deepest nesting of prose both register writers accept, counted from the
 * register's root. Typst refuses seventeen nested blockquotes, which measure
 * 19 here, so the exact bound is 18, and this sits two levels under it so a
 * Typst release that lowers the limit does not refuse prose that rendered
 * before.
 */
export const deepestProse = 16;

const prose = unified().use(remarkParse).use(remarkGfm);

const overviewColumns = [
  'register.number',
  'register.title',
  'register.elements',
  'register.category',
  'register.severity',
  'register.status',
] as const;

const recordNesting = 2;

type FlowContent = BlockContent | DefinitionContent;

const flowTypes = {
  blockquote: true,
  code: true,
  definition: true,
  footnoteDefinition: true,
  heading: true,
  html: true,
  list: true,
  paragraph: true,
  table: true,
  thematicBreak: true,
} satisfies Record<FlowContent['type'], true>;

type Wording = {
  readonly messages: ExportText;
  readonly terms: RenderTerms;
};

type SectionContext = Wording & {
  readonly model: Model;
  readonly tag: string | undefined;
  readonly elements: ReadonlyMap<ElementId, Element>;
  readonly depth: Heading['depth'];
};

/**
 * The register tree shared by Markdown and Typst. Threat anchors use stable
 * numbers. A threat, mitigation or assumption holding links ends with one line
 * of them, each its label linked to its address and the host after it, and a
 * threat's tags are a field of its own. Records follow their threats, with the assumptions on the model and
 * on elements in one section, those on elements grouped under each element.
 * A `tag` keeps the threats carrying it or naming an element that carries
 * it, says so under the title, and keeps the assumptions on the model and,
 * of those on elements, the ones under an element carrying it.
 * Author prose keeps Markdown and raw HTML, with headings demoted below their
 * section. Prose beyond `deepestProse` becomes plain text. Locale controls
 * framing and stored-value labels, never author text or anchor identities.
 */
export function registerDocument(
  model: Model,
  locale: Locale,
  options: RegisterOptions = {},
): Root {
  const first = options.headingLevel ?? 1;
  const threats = inNumberOrder(keptThreats(model, options.tag));
  const context: SectionContext = {
    messages: exportText(locale),
    terms: renderTerms(locale),
    model,
    tag: options.tag,
    elements: elementsById(model.elements),
    depth: boundedDepth(first + (options.title === false ? 0 : 1)),
  };
  return {
    type: 'root',
    children: [
      ...(options.title === false
        ? []
        : [heading(first, registerTitle(model, context))]),
      ...tagNote(context),
      threats.length === 0
        ? paragraph(context.messages.t('register.no-threats'))
        : overviewTable(threats, context),
      ...modelAssumptionSection(context),
      ...threats.flatMap((threat) => threatSection(threat, context)),
    ],
  };
}

/**
 * The register's title heading and its overview table alone, one row per
 * threat in number order, a `tag` narrowing it as it narrows
 * {@link registerDocument}. With no threat sections to link to, a row's number
 * is plain text rather than a link.
 */
export function registerOverviewDocument(
  model: Model,
  locale: Locale,
  options: Pick<RegisterOptions, 'tag'> = {},
): Root {
  const threats = inNumberOrder(keptThreats(model, options.tag));
  const context: SectionContext = {
    messages: exportText(locale),
    terms: renderTerms(locale),
    model,
    tag: options.tag,
    elements: elementsById(model.elements),
    depth: 2,
  };
  return {
    type: 'root',
    children: [
      heading(1, registerTitle(model, context)),
      ...tagNote(context),
      threats.length === 0
        ? paragraph(context.messages.t('register.no-threats'))
        : overviewTable(threats, context, (number) => text(String(number))),
    ],
  };
}

function keptThreats(model: Model, tag: string | undefined): Threat[] {
  return tag === undefined
    ? [...model.threats]
    : taggedThreats(model.threats, model.elements, tag);
}

function tagNote({ messages, tag }: SectionContext): Paragraph[] {
  return tag === undefined
    ? []
    : [paragraph(messages.t('register.tag-filter', { tag }))];
}

function registerTitle(model: Model, { messages }: Wording): string {
  const title = headingText(model.metadata.title);
  return title.length === 0
    ? messages.t('register.untitled')
    : messages.t('register.titled', { title });
}

function overviewTable(
  threats: readonly Threat[],
  context: SectionContext,
  numberCell: (number: number) => PhrasingContent = threatLink,
): Table {
  return {
    type: 'table',
    children: [
      tableRow(overviewColumns.map((column) => context.messages.t(column))),
      ...threats.map((threat) =>
        tableRow([
          numberCell(threat.number),
          threat.title,
          elementNames(threat, context),
          categoryLabel(threat.category, context.terms),
          badgeText({ kind: 'severity', value: threat.severity }, context),
          badgeText({ kind: 'status', value: threat.status }, context),
        ]),
      ),
    ],
    data: { registerOverview: true },
  };
}

function tableRow(cells: readonly (PhrasingContent | string)[]): TableRow {
  return {
    type: 'tableRow',
    children: cells.map((cell): TableCell => ({
      type: 'tableCell',
      children: [typeof cell === 'string' ? text(cell) : cell],
    })),
  };
}

function modelAssumptionSection(context: SectionContext): RootContent[] {
  const { model, messages } = context;
  const assumptions = model.assumptions.filter(
    (assumption) => assumption.appliesToModel,
  );
  const listed = (held: readonly Assumption[]) =>
    recordList(
      held.map((assumption) => assumptionItem(assumption, context)),
      context,
    );
  const onElements = model.elements.flatMap((element) => {
    if (context.tag !== undefined && !tagsOf(element).includes(context.tag)) {
      return [];
    }
    const linking = model.assumptions.filter((assumption) =>
      assumption.elements.includes(element.id),
    );
    return linking.length === 0
      ? []
      : labelled(elementName(element.id, context), listed(linking));
  });
  if (onElements.length === 0) {
    return assumptions.length === 0
      ? []
      : [
          heading(context.depth, messages.t('terms.model-assumptions')),
          ...listed(assumptions),
        ];
  }
  return [
    heading(context.depth, messages.t('terms.model-and-element-assumptions')),
    ...(assumptions.length === 0
      ? []
      : labelled(messages.t('register.whole-model'), listed(assumptions))),
    ...onElements,
  ];
}

function threatSection(threat: Threat, context: SectionContext): RootContent[] {
  const { t } = context.messages;
  return [
    threatAnchor(threat.number),
    {
      ...heading(
        context.depth,
        headingText(
          t('register.threat', {
            number: String(threat.number),
            title: threat.title,
          }),
        ),
      ),
      data: { registerTarget: threatTarget(threat.number) },
    },
    fieldList(threat, context),
    ...labelled(
      t('register.description'),
      proseContent(threat.description, context),
    ),
    ...labelled(
      t('terms.mitigations'),
      recordList(
        recordsLinkedTo(context.model.mitigations, threat.id).map(
          (mitigation) => mitigationItem(mitigation, context),
        ),
        context,
      ),
    ),
    ...labelled(
      t('terms.assumptions'),
      recordList(
        recordsLinkedTo(context.model.assumptions, threat.id).map(
          (assumption) => assumptionItem(assumption, context),
        ),
        context,
      ),
    ),
  ];
}

function threatAnchor(number: number): Html {
  return {
    type: 'html',
    value: `<a name="${threatTarget(number)}"></a>`,
    data: { registerTarget: true },
  };
}

function threatLink(number: number): Link {
  const target = threatTarget(number);
  return {
    type: 'link',
    url: `#${target}`,
    children: [text(String(number))],
    data: { registerTarget: target },
  };
}

function threatTarget(number: number): string {
  return `threat-${String(number)}`;
}

function fieldList(threat: Threat, context: SectionContext): List {
  const { t } = context.messages;
  const flags = threatFlags(context.model, threat).map((flag) =>
    badgeText({ kind: 'flag', value: flag }, context),
  );
  const fields: readonly (readonly [string, readonly PhrasingContent[]])[] = [
    [t('register.elements'), [text(elementNames(threat, context))]],
    [
      t('register.category'),
      [text(categoryLabel(threat.category, context.terms))],
    ],
    [
      t('register.severity'),
      [badgeText({ kind: 'severity', value: threat.severity }, context)],
    ],
    [
      t('register.status'),
      [badgeText({ kind: 'status', value: threat.status }, context)],
    ],
    [
      t('register.flags'),
      flags.length === 0
        ? [text(t('register.none'))]
        : flags.flatMap((flag, index) =>
            index === 0 ? [flag] : [text(', '), flag],
          ),
    ],
    ...(tagsOf(threat).length === 0
      ? []
      : [[t('register.tags'), [text(tagsOf(threat).join(', '))]] as const]),
    ...(linksOf(threat).length === 0
      ? []
      : [[t('register.links'), linkLine(linksOf(threat))] as const]),
  ];
  return {
    type: 'list',
    ordered: false,
    spread: false,
    children: fields.map(([label, value]) => ({
      type: 'listItem',
      spread: false,
      children: [field(label, value, context)],
    })),
    data: { registerFacts: true },
  };
}

function field(
  label: string,
  value: readonly PhrasingContent[],
  { messages }: Wording,
): Paragraph {
  const name: PhrasingContent = { type: 'strong', children: [text(label)] };
  return {
    type: 'paragraph',
    children: messages
      .parts('register.field', { label: name, value })
      .flatMap((part): PhrasingContent[] => {
        if (part === name) {
          return [name];
        }
        if (part === value) {
          return [...value];
        }
        return typeof part === 'string' && part.length > 0 ? [text(part)] : [];
      }),
  };
}

function linkLine(links: readonly RecordLink[]): PhrasingContent[] {
  return links.flatMap((link, index): PhrasingContent[] => [
    ...(index === 0 ? [] : [text(', ')]),
    {
      type: 'link',
      url: link.url,
      children: [text(headingText(link.label))],
      data: { recordLink: true },
    },
    text(` (${linkHost(link.url)})`),
  ]);
}

function recordLinks(
  record: { readonly links?: readonly RecordLink[] | undefined },
  context: SectionContext,
): Paragraph[] {
  const links = linksOf(record);
  return links.length === 0
    ? []
    : [field(context.messages.t('register.links'), linkLine(links), context)];
}

function labelled(label: string, content: RootContent[]): RootContent[] {
  return [
    {
      type: 'paragraph',
      children: [{ type: 'strong', children: [text(label)] }],
      data: { registerLead: true },
    },
    ...content,
  ];
}

function recordList(
  items: readonly ListItem[],
  { messages }: Wording,
): RootContent[] {
  return items.length === 0
    ? [paragraph(messages.t('register.none-recorded'))]
    : [{ type: 'list', ordered: false, spread: true, children: [...items] }];
}

function mitigationItem(
  mitigation: Mitigation,
  context: SectionContext,
): ListItem {
  const title = headingText(mitigation.title);
  return recordItem(
    [
      badgeText({ kind: 'mitigation', value: mitigation.status }, context),
      ...(title.length === 0
        ? []
        : [text(' '), { type: 'strong' as const, children: [text(title)] }]),
    ],
    [
      ...proseContent(mitigation.prose, context, recordNesting),
      ...recordLinks(mitigation, context),
    ],
  );
}

function assumptionItem(
  assumption: Assumption,
  context: SectionContext,
): ListItem {
  return recordItem(
    [badgeText({ kind: 'assumption', value: assumption.status }, context)],
    [
      ...proseContent(assumption.prose, context, recordNesting),
      ...recordLinks(assumption, context),
    ],
  );
}

function recordItem(lead: PhrasingContent[], content: FlowContent[]): ListItem {
  return {
    type: 'listItem',
    spread: true,
    children: [
      {
        type: 'paragraph',
        children: lead,
        data: { registerLead: true },
      },
      ...content,
    ],
  };
}

function proseContent(
  written: string,
  context: SectionContext,
  enclosing = 0,
): FlowContent[] {
  const parsed = prose.parse(written);
  if (parsed.children.length === 0) {
    return [paragraph(context.messages.t('register.none-recorded'))];
  }
  const flow = parsed.children.filter(isFlow);
  if (
    flow.length < parsed.children.length ||
    nestingOf(parsed) + enclosing > deepestProse
  ) {
    return [paragraph(written)];
  }
  visit(parsed, 'heading', (node) => {
    node.depth = boundedDepth(context.depth + node.depth);
  });
  return flow;
}

function isFlow(node: RootContent): node is FlowContent {
  return Object.hasOwn(flowTypes, node.type);
}

function nestingOf(tree: Root): number {
  const pending: { readonly node: Nodes; readonly depth: number }[] = [
    { node: tree, depth: 0 },
  ];
  let deepest = 0;
  for (const { node, depth } of pending) {
    deepest = Math.max(deepest, depth);
    if (isParent(node)) {
      for (const child of node.children) {
        pending.push({ node: child, depth: depth + 1 });
      }
    }
  }
  return deepest;
}

function isParent(node: Nodes): node is Parents {
  return Object.hasOwn(node, 'children');
}

function elementNames(threat: Threat, context: SectionContext): string {
  const names = [
    ...(threat.appliesToModel
      ? [context.messages.t('register.whole-model')]
      : []),
    ...threat.elements.map((id) => elementName(id, context)),
  ];
  return names.length === 0
    ? context.messages.t('register.none')
    : names.join(', ');
}

function elementName(id: ElementId, context: SectionContext): string {
  const named = ownName(id, context);
  const diagrams = diagramsOf(context.model, id);
  return diagrams.length > 1
    ? context.messages.t('register.element-on-diagrams', {
        name: named,
        diagrams: diagrams
          .map((diagram) => headingText(diagram.title) || diagram.id)
          .join(', '),
      })
    : named;
}

function ownName(
  id: ElementId,
  { elements, messages }: SectionContext,
): string {
  const element = elements.get(id);
  const flow = element === undefined ? undefined : unlabelledFlow(element);
  if (flow !== undefined) {
    const { source, target, bidirectional } = flowEnds(flow, elements);
    const free = messages.t('register.free-point');
    return messages.t(
      bidirectional ? 'register.flow-between' : 'register.flow-from-to',
      { source: flowEndName(source, free), target: flowEndName(target, free) },
    );
  }
  return element === undefined || isEmptyName(element.name) ? id : element.name;
}

function badgeText(badge: RegisterBadge, { terms }: Wording): Text {
  return {
    type: 'text',
    value: badgeLabel(badge, terms),
    data: { registerBadge: badge },
  };
}
