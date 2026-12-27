import { escapedForTerminal, quotedForTerminal } from '@saerskriven/formats';
import {
  assumptionHasReference,
  assumptionSchema,
  isEmptyName,
  linksOf,
  openingWords,
  tagsOf,
  mitigationHasReference,
  mitigationSchema,
  type Assumption,
  type Link,
  type Mitigation,
} from '@saerskriven/model';
import { z } from 'zod';
import { quotedList } from './reading.js';
import type { ResponseFormat } from './search.js';

const openingLength = 100;

const recordContextSchema = z.object({
  unlinked: z
    .literal(true)
    .optional()
    .describe('Given where the record is linked to nothing.'),
});

/**
 * How many links a record holds, which a concise read carries in place of
 * the links themselves, and only where the record holds any.
 */
export const linkCountSchema = z
  .int()
  .positive()
  .optional()
  .describe(
    'How many links the record holds, where it holds any. A detailed read lists them.',
  );

/** {@link linkCountSchema} as a field to spread into a concise row. */
export function linkCount(record: {
  readonly links?: readonly Link[] | undefined;
}): { readonly linkCount?: number } {
  const count = linksOf(record).length;
  return count === 0 ? {} : { linkCount: count };
}

/**
 * A record's links as the one line a text result carries, each its label
 * quoted and its address after it, or nothing where it holds none.
 */
export function renderLinks(record: {
  readonly links?: readonly Link[] | undefined;
}): readonly string[] {
  const links = linksOf(record);
  return links.length === 0
    ? []
    : [
        `links: ${links.map(({ label, url }) => `${quotedForTerminal(label)} ${escapedForTerminal(url)}`).join(', ')}`,
      ];
}

/**
 * The tags an element or a threat carries, which every read lists, and only
 * where it carries any.
 */
export const tagsRowSchema = z
  .array(z.string())
  .optional()
  .describe(
    'The tags the record carries, where it carries any: free text, matched exactly, case included.',
  );

/** {@link tagsRowSchema} as a field to spread into a row. */
export function tagsField(record: {
  readonly tags?: readonly string[] | undefined;
}): { readonly tags?: string[] } {
  const tags = tagsOf(record);
  return tags.length === 0 ? {} : { tags: [...tags] };
}

/**
 * An element's or a threat's tags as the one line a text result carries,
 * each quoted, or nothing where it carries none.
 */
export function renderTags(record: {
  readonly tags?: readonly string[] | undefined;
}): readonly string[] {
  const tags = tagsOf(record);
  return tags.length === 0 ? [] : [`tags: ${quotedList(tags)}`];
}

const mitigationRowSchema = mitigationSchema
  .extend({
    kind: z.literal('mitigation'),
    title: mitigationSchema.shape.title.optional(),
    threats: mitigationSchema.shape.threats.optional(),
    opening: z
      .string()
      .optional()
      .describe(
        'The opening words of the prose, on a concise row of a mitigation with no title.',
      ),
    prose: mitigationSchema.shape.prose.optional(),
    linkCount: linkCountSchema,
  })
  .extend(recordContextSchema.shape);

/**
 * An assumption as a summary carries it: the whole record with its links
 * counted in `linkCount` in place of listing them.
 */
export const conciseAssumptionSchema = assumptionSchema
  .omit({ links: true })
  .extend({ linkCount: linkCountSchema });

/** One assumption as a summary carries it. */
export type ConciseAssumption = z.infer<typeof conciseAssumptionSchema>;

/** {@link conciseAssumptionSchema} of one assumption. */
export function conciseAssumption(assumption: Assumption): ConciseAssumption {
  const { links: _links, ...held } = assumption;
  return { ...held, ...linkCount(assumption) };
}

const assumptionRowSchema = assumptionSchema
  .extend({
    kind: z.literal('assumption'),
    threats: assumptionSchema.shape.threats.optional(),
    elements: assumptionSchema.shape.elements.optional(),
    appliesToModel: assumptionSchema.shape.appliesToModel.optional(),
    linkCount: linkCountSchema,
  })
  .extend(recordContextSchema.shape);

/**
 * One mitigation or assumption as a record search carries it: the whole
 * record under its kind, with `unlinked` true where it is linked to nothing.
 * A concise row leaves out a mitigation's `prose`, giving its opening words
 * where the mitigation has no title, and keeps an assumption's,
 * which is the only text an assumption has, and counts a record's links in
 * `linkCount` in place of listing them. It leaves out an empty title and an
 * empty list, and either form leaves out `appliesToModel` where it is false.
 */
export const recordRowSchema = z.discriminatedUnion('kind', [
  mitigationRowSchema,
  assumptionRowSchema,
]);

/** One record as a record search carries it. */
export type RecordRow = z.infer<typeof recordRowSchema>;

/** A whole mitigation or assumption under its kind, as a record search filters it. */
export type KindedRecord =
  | (Mitigation & { readonly kind: 'mitigation' })
  | (Assumption & { readonly kind: 'assumption' });

/**
 * One record as a search in `format` carries it: the whole record, less a
 * mitigation's prose where the search is concise, and whether it is linked
 * to nothing.
 */
export function recordRow(
  record: KindedRecord,
  format: ResponseFormat,
): RecordRow {
  const unlinked = linkedToNothing(record) ? { unlinked: true as const } : {};
  if (format === 'detailed') {
    if (record.kind === 'mitigation') {
      return { ...record, ...unlinked };
    }
    const { appliesToModel, ...held } = record;
    return {
      ...held,
      ...(appliesToModel ? { appliesToModel } : {}),
      ...unlinked,
    };
  }
  if (record.kind === 'assumption') {
    const { threats, elements, appliesToModel, ...held } =
      conciseAssumption(record);
    return {
      kind: record.kind,
      ...held,
      ...(threats.length === 0 ? {} : { threats }),
      ...(elements.length === 0 ? {} : { elements }),
      ...(appliesToModel ? { appliesToModel } : {}),
      ...unlinked,
    };
  }
  return {
    kind: record.kind,
    id: record.id,
    ...(isEmptyName(record.title) ? {} : { title: record.title }),
    ...(isEmptyName(record.title) && !isEmptyName(record.prose)
      ? { opening: openingWords(record.prose, openingLength) }
      : {}),
    status: record.status,
    ...(record.threats.length === 0 ? {} : { threats: record.threats }),
    ...linkCount(record),
    ...unlinked,
  };
}

/**
 * Whether a record is linked to nothing: a mitigation linking no threat, or
 * an assumption linking no threat and no element that does not apply to the
 * model.
 */
export function linkedToNothing(record: KindedRecord): boolean {
  return record.kind === 'mitigation'
    ? !mitigationHasReference(record)
    : !assumptionHasReference(record);
}

/**
 * One mitigation as the lines a text result carries: its id, its status
 * with any `qualifiers` after it, and its title, then its prose and its
 * links indented beneath where it has any.
 */
export function renderMitigation(
  mitigation: Mitigation,
  qualifiers: readonly string[] = [],
): readonly string[] {
  return [
    `${recordHeading(mitigation, qualifiers)}: ${escapedForTerminal(mitigation.title)}`,
    ...(mitigation.prose === ''
      ? []
      : [`  ${escapedForTerminal(mitigation.prose)}`]),
    ...renderLinks(mitigation).map((line) => `  ${line}`),
  ];
}

/**
 * One assumption as the line a text result carries: its id, its status
 * with any `qualifiers` after it, and its prose.
 */
export function renderAssumption(
  assumption: Pick<Assumption, 'id' | 'status' | 'prose'>,
  qualifiers: readonly string[] = [],
): string {
  return `${recordHeading(assumption, qualifiers)}: ${escapedForTerminal(assumption.prose)}`;
}

/**
 * One assumption as the lines a text result carries: the line
 * {@link renderAssumption} writes, then, indented beneath, the elements it
 * links and its links where it holds any, or their count where it is
 * {@link ConciseAssumption}.
 */
export function renderAssumptionLines(
  assumption: Assumption | ConciseAssumption,
  qualifiers: readonly string[] = [],
): readonly string[] {
  return [
    renderAssumption(assumption, qualifiers),
    ...(assumption.elements.length === 0
      ? []
      : [`  elements: ${quotedList(assumption.elements)}`]),
    ...('linkCount' in assumption && assumption.linkCount !== undefined
      ? [`  links: ${String(assumption.linkCount)}`]
      : renderLinks({
          links: 'links' in assumption ? assumption.links : undefined,
        }).map((line) => `  ${line}`)),
  ];
}

/** What a text result says of an assumption or a threat that applies to the model. */
export const appliesToModelQualifier = 'applies to the model';

/**
 * The qualifier an assumption read on a threat carries where it also
 * applies to the model, for {@link renderAssumption}.
 */
export function threatReadQualifiers(
  assumption: Pick<Assumption, 'appliesToModel'>,
): readonly string[] {
  return assumption.appliesToModel ? ['also applies to the model'] : [];
}

/**
 * One record of a record search as the lines its text result carries: its
 * kind and the lines of its renderer, whose heading says where an
 * assumption applies to the model and where the record is linked to
 * nothing, then the threats it links, and the elements an assumption links
 * where it links any. A mitigation's prose, where the row carries it, comes
 * after the threats and one level deeper, and a record's links, or their
 * count where the row is concise, come last.
 */
export function renderRecord(row: RecordRow): readonly string[] {
  const qualifiers = [
    ...(row.kind === 'assumption' && row.appliesToModel === true
      ? [appliesToModelQualifier]
      : []),
    ...(row.unlinked === true ? ['linked to nothing'] : []),
  ];
  const threats = `    threats: ${quotedList(row.threats ?? [])}`;
  if (row.kind === 'assumption') {
    return [
      `  assumption ${renderAssumption(row, qualifiers)}`,
      threats,
      ...(row.elements === undefined || row.elements.length === 0
        ? []
        : [`    elements: ${quotedList(row.elements)}`]),
      ...countedLinks(row),
    ];
  }
  const [heading = '', ...prose] = renderMitigation(
    {
      ...row,
      title: row.opening ?? row.title ?? '',
      threats: row.threats ?? [],
      prose: row.prose ?? '',
    },
    row.opening === undefined ? qualifiers : ['untitled', ...qualifiers],
  );
  return [
    `  mitigation ${heading}`,
    threats,
    ...prose.map((line) => `    ${line}`),
    ...(row.linkCount === undefined ? [] : countedLinks(row)),
  ];
}

function countedLinks(row: RecordRow): readonly string[] {
  if (row.linkCount !== undefined) {
    return [`    links: ${String(row.linkCount)}`];
  }
  return row.kind === 'assumption'
    ? renderLinks(row).map((line) => `    ${line}`)
    : [];
}

function recordHeading(
  record: { readonly id: string; readonly status: string },
  qualifiers: readonly string[],
): string {
  return `${quotedForTerminal(record.id)} (${[record.status, ...qualifiers].join(', ')})`;
}
