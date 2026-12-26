import {
  badgeTextColour,
  defaultRenderTheme,
  type RenderTheme,
  type UnplacedEndpoint,
} from '@saerskriven/canvas';
import type { Locale } from '@saerskriven/i18n';
import type { Model } from '@saerskriven/model';
import { Result } from 'effect';
import type { List, RootContent, Table } from 'mdast';
import type { DiagramOptions } from './diagram-options.js';
import type { RegisterOptions } from './register-options.js';
import { badgeColour } from './register-badges.js';
import { registerDocument } from './register-tree.js';
import { renderSvg } from './svg-document.js';

const escapable = /["\\]|\p{Cc}/gu;

const softBreaks = /\r?\n/gu;

const badgeReach = 1;

const outlineReach = '0.3em';

const longestDestination = 8000;

const textLanguage = {
  'en-CA': [],
  'fr-CA': ['#set text(lang: "fr", region: "CA")'],
  sv: ['#set text(lang: "sv")'],
} as const satisfies Record<Locale, readonly string[]>;

/** Complete Typst source and the flow endpoints its diagrams did not draw. */
export type TypstDocument = {
  readonly typst: string;
  readonly unplaced: readonly UnplacedEndpoint[];
};

/**
 * Every diagram and the full register as self-contained Typst source.
 * Model text stays in string literals, never executable markup.
 * The compiler supplies the fonts named by the theme. A `tag` narrows the
 * register as `registerDocument` narrows it, and every diagram is drawn
 * whole.
 */
export function renderTypst(
  model: Model,
  locale: Locale,
  theme: RenderTheme = defaultRenderTheme,
  options: DiagramOptions & Pick<RegisterOptions, 'tag'> = {},
): TypstDocument {
  const drawings = model.diagrams.map((diagram) =>
    renderSvg(diagram, model, locale, theme, {
      showThreatLabels: options.showThreatLabels,
    }),
  );
  return {
    typst: [
      preamble(model, locale, theme),
      ...model.diagrams.map((diagram, index) =>
        diagramPage(diagram.title, drawings[index].svg),
      ),
      blocksOf(
        registerDocument(model, locale, { tag: options.tag }).children,
        theme,
      ),
    ].join('\n\n'),
    unplaced: drawings.flatMap((drawing) => drawing.unplaced),
  };
}

function preamble(model: Model, locale: Locale, theme: RenderTheme): string {
  return [
    `#set document(title: ${literal(model.metadata.title)}, date: none)`,
    `#set page(paper: "a4", margin: 2cm, numbering: "1", fill: rgb(${literal(theme.colours.background)}))`,
    `#set text(font: ${literal(theme.fonts.body)}, size: 10pt, fill: rgb(${literal(theme.colours.text)}))`,
    ...textLanguage[locale],
    `#show raw: set text(font: ${literal(theme.fonts.code)}, size: 9pt)`,
    `#set table(inset: ${tableInset(theme)}, stroke: ${hairline(theme)})`,
    `#set line(stroke: ${hairline(theme)})`,
    '#set list(marker: ([•], [–]))',
    '#show link: underline',
    ...(theme.badges.style === 'outline'
      ? [`#set par(spacing: 1.2em + ${String(theme.badges.borderWidth / 2)}pt)`]
      : []),
    badgeDefinition(theme),
    leadDefinition(theme),
    factsDefinition(theme),
    '#show table: set text(size: 8pt)',
  ].join('\n');
}

function diagramPage(title: string, svg: string): string {
  return [
    '#page(flipped: true)[',
    '#grid(rows: (auto, 1fr), row-gutter: 1em,',
    `heading(level: 1)[${shown(title)}],`,
    'align(center + horizon)[',
    `#image(bytes(${literal(svg)}), format: "svg", alt: ${literal(title)}, fit: "contain", width: 100%, height: 100%)`,
    '],',
    ')',
    ']',
  ].join('\n');
}

function blocksOf(nodes: readonly RootContent[], theme: RenderTheme): string {
  return nodes
    .map((node) => typstOf(node, theme))
    .filter((block) => block.length > 0)
    .join('\n\n');
}

function inlineOf(nodes: readonly RootContent[], theme: RenderTheme): string {
  return nodes.map((node) => typstOf(node, theme)).join('');
}

function typstOf(node: RootContent, theme: RenderTheme): string {
  switch (node.type) {
    case 'blockquote':
      return `#quote(block: true)[\n${blocksOf(node.children, theme)}\n]`;
    case 'break':
      return '#linebreak()';
    case 'code':
      return `#raw(block: true, ${literal(node.value)})`;
    case 'definition':
      return shown(`[${node.label ?? node.identifier}]: ${node.url}`);
    case 'delete':
      return `#strike[${inlineOf(node.children, theme)}]`;
    case 'emphasis':
      return `#emph[${inlineOf(node.children, theme)}]`;
    case 'footnoteDefinition':
      return blocksOf(node.children, theme);
    case 'footnoteReference':
      return shown(`[${node.label ?? node.identifier}]`);
    case 'heading':
      return `#heading(level: ${String(node.depth)})[${inlineOf(node.children, theme)}]${node.data?.registerTarget === undefined ? '' : ` <${node.data.registerTarget}>`}`;
    case 'html':
      return node.data?.registerTarget === true ? '' : shown(node.value);
    case 'image':
      return addressed(shown(node.alt ?? ''), node.alt ?? '', node.url);
    case 'imageReference':
      return shown(node.alt ?? '');
    case 'inlineCode':
      return `#raw(${literal(node.value)})`;
    case 'link':
      if (node.data?.recordLink === true) {
        return `#link(${literal(destination(node.url))})[${inlineOf(node.children, theme)}]`;
      }
      return node.data?.registerTarget === undefined
        ? addressed(
            inlineOf(node.children, theme),
            plainTextOf(node.children),
            node.url,
          )
        : `#link(<${node.data.registerTarget}>)[${inlineOf(node.children, theme)}]`;
    case 'linkReference':
      return inlineOf(node.children, theme);
    case 'list':
      return node.data?.registerFacts === true
        ? `#saer-facts(${listOf(node, theme).slice(1)})`
        : listOf(node, theme);
    case 'listItem':
      return `[${blocksOf(node.children, theme)}]`;
    case 'paragraph':
      return node.data?.registerLead === true
        ? `#saer-lead[${inlineOf(node.children, theme)}]`
        : inlineOf(node.children, theme);
    case 'strong':
      return `#strong[${inlineOf(node.children, theme)}]`;
    case 'table':
      return tableOf(node, theme);
    case 'tableCell':
      return `[${inlineOf(node.children, theme)}]`;
    case 'tableRow':
      return node.children.map((cell) => typstOf(cell, theme)).join(', ');
    case 'text':
      return node.data?.registerBadge === undefined
        ? shown(node.value.replace(softBreaks, ' '))
        : `#saer-badge(${literal(node.value)}, rgb(${literal(badgeColour(theme, node.data.registerBadge))}))`;
    case 'thematicBreak':
      return '#line(length: 100%)';
    case 'yaml':
      return '';
    default:
      return unwritten(node);
  }
}

function destination(url: string): string {
  const encoded = Result.getOrElse(
    Result.try(() => new URL(url).href),
    () => url,
  );
  return encoded.length > longestDestination ? url : encoded;
}

function unwritten(_node: never): string {
  return '';
}

function addressed(label: string, plain: string, url: string): string {
  return url.length === 0 || plain === url
    ? label
    : `${label}${shown(` (${url})`)}`;
}

function plainTextOf(nodes: readonly RootContent[]): string {
  return nodes
    .map((node) =>
      node.type === 'text' || node.type === 'inlineCode' ? node.value : '',
    )
    .join('');
}

function listOf(list: List, theme: RenderTheme): string {
  const { ordered, start } = list;
  const settings = [
    ...(ordered === true && typeof start === 'number' && start !== 1
      ? [`start: ${String(start)}`]
      : []),
    ...(list.spread === true ? ['tight: false'] : []),
  ];
  return `${ordered === true ? '#enum' : '#list'}(${[
    ...settings,
    ...list.children.map((item) => typstOf(item, theme)),
  ].join(', ')})`;
}

function tableOf({ children: rows, data }: Table, theme: RenderTheme): string {
  const [header] = rows;
  const columns =
    header !== undefined && header.type === 'tableRow'
      ? header.children.length
      : 1;
  const written = rows.map((row) => typstOf(row, theme));
  const [names = '', ...rest] = written;
  const cells =
    data?.registerOverview === true
      ? [`table.header(${names})`, ...rest]
      : written;
  return `#table(columns: ${String(columns)},\n${cells.join(',\n')},\n)`;
}

function shown(value: string): string {
  return `#${literal(value)}`;
}

function literal(value: string): string {
  return `"${value.replace(escapable, escapeOf)}"`;
}

function escapeOf(character: string): string {
  if (character === '"' || character === '\\') {
    return `\\${character}`;
  }
  if (character === '\n' || character === '\t') {
    return character;
  }
  return `\\u{${character.charCodeAt(0).toString(16)}}`;
}

function badgeDefinition(theme: RenderTheme): string {
  const beyond = badgeBeyond(theme);
  const lettering =
    theme.badges.text === 'auto' && beyond !== undefined
      ? 'tone'
      : `rgb(${literal(badgeTextColour(theme, theme.colours.text))})`;
  const ring = theme.badges.borderWidth / 2;
  const reach =
    beyond === undefined
      ? `${String(badgeReach)}pt`
      : `${outlineReach} + ${String(ring)}pt`;
  return `#let saer-badge(label, tone) = box(inset: (x: ${String(3 + ring)}pt), outset: (x: ${String(-ring)}pt, y: ${reach}), radius: 2pt, fill: ${beyond === undefined ? 'tone' : 'none'}, stroke: (paint: tone, thickness: ${String(theme.badges.borderWidth)}pt), text(fill: ${lettering}, label))`;
}

function badgeBeyond(theme: RenderTheme): string | undefined {
  return theme.badges.style === 'outline'
    ? `(${outlineReach} + ${String(theme.badges.borderWidth)}pt)`
    : undefined;
}

function leadDefinition(theme: RenderTheme): string {
  const beyond = badgeBeyond(theme);
  return beyond === undefined
    ? '#let saer-lead(lead) = block(sticky: true, below: 0.8em, lead)'
    : `#let saer-lead(lead) = block(sticky: true, below: 0.5em + ${beyond}, { set par(leading: 0.4em + ${beyond}); lead })`;
}

function factsDefinition(theme: RenderTheme): string {
  const beyond = badgeBeyond(theme);
  const facts =
    beyond === undefined
      ? 'facts'
      : `{ set par(leading: 0.1em + 2 * ${beyond}); facts }`;
  return `#let saer-facts(facts) = layout(area => block(breakable: measure(${facts}, width: area.width).height > area.height, ${facts}))`;
}

function tableInset(theme: RenderTheme): string {
  const beyond = badgeBeyond(theme);
  return beyond === undefined ? '5pt' : `(x: 5pt, y: 3pt + ${beyond})`;
}

function hairline(theme: RenderTheme): string {
  return `0.5pt + rgb(${literal(theme.colours.muted)})`;
}
