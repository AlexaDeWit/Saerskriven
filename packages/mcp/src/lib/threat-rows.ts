import { escapedForTerminal, quotedForTerminal } from '@saerskriven/formats';
import {
  acceptedTextSchema,
  assumptionIdSchema,
  assumptionSchema,
  elementIdSchema,
  linksOf,
  linksSchema,
  mitigationIdSchema,
  mitigationSchema,
  recordsLinkedTo,
  severitySchema,
  threatFlagSchema,
  threatFlags,
  threatIdSchema,
  threatSchema,
  threatStatusSchema,
  type Model,
  type Threat,
  type ThreatCategory,
  type ThreatFlag,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { quotedList } from './reading.js';
import {
  appliesToModelQualifier,
  linkCount,
  linkCountSchema,
  renderAssumptionLines,
  renderLinks,
  renderMitigation,
  renderTags,
  tagsField,
  tagsRowSchema,
  threatReadQualifiers,
} from './record-rows.js';

/** A threat's category as every result names it, which is how a call takes one. */
export const categoryNameSchema = z
  .string()
  .describe(
    'The methodology and the category joined by a slash, such as `STRIDE/tampering`, as the `category` filter of saer_find and a `put` of a threat take it.',
  );

const threatRowSchema = z.object({
  number: z.int().positive(),
  id: threatIdSchema,
  title: acceptedTextSchema,
  status: threatStatusSchema,
  severity: severitySchema,
  category: categoryNameSchema,
  elements: z.array(elementIdSchema),
  appliesToModel: z
    .literal(true)
    .optional()
    .describe('Given where the threat applies to the model as a whole.'),
  flags: z
    .array(threatFlagSchema)
    .optional()
    .describe('The flags raised on the threat, where any is.'),
  linkCount: linkCountSchema,
  tags: tagsRowSchema,
});

/**
 * A threat row with its description, its links in place of their count, and
 * the mitigations and assumptions linked to it, which is what a caller reads
 * to judge the threat rather than to find it.
 */
export const threatDetailSchema = threatRowSchema.extend({
  description: acceptedTextSchema.optional(),
  links: linksSchema,
  mitigations: z.array(mitigationSchema).optional(),
  assumptions: z.array(assumptionSchema).optional(),
  mitigationsAbove: z
    .array(mitigationIdSchema)
    .optional()
    .describe(
      'The ids of the linked mitigations that an earlier threat of this page gives in full.',
    ),
  assumptionsAbove: z
    .array(assumptionIdSchema)
    .optional()
    .describe('The same for the linked assumptions.'),
});

/** One threat as a search carries it. */
export type ThreatDetail = z.infer<typeof threatDetailSchema>;

/** The identifying fields of one threat, and the flags `model` raises on it. */
export function threatRow(threat: Threat, model: Model): ThreatDetail {
  const flags = threatFlags(model, threat);
  return {
    number: threat.number,
    id: threat.id,
    title: threat.title,
    status: threat.status,
    severity: threat.severity,
    category: categoryName(threat.category),
    elements: threat.elements,
    ...(threat.appliesToModel ? { appliesToModel: true } : {}),
    ...(flags.length === 0 ? {} : { flags: [...flags] }),
    ...linkCount(threat),
    ...tagsField(threat),
  };
}

/** One threat row with its description and the records `model` links to it. */
export function threatDetail(threat: Threat, model: Model): ThreatDetail {
  const { linkCount: _count, ...row } = threatRow(threat, model);
  const links = linksOf(threat);
  return {
    ...row,
    ...(links.length === 0 ? {} : { links: [...links] }),
    ...(threat.description === '' ? {} : { description: threat.description }),
    mitigations: recordsLinkedTo(model.mitigations, threat.id),
    assumptions: recordsLinkedTo(model.assumptions, threat.id),
  };
}

/**
 * The rows of one page with each mitigation and assumption in full on the
 * first row that carries it alone. Every later row names it by its id in
 * `mitigationsAbove` or `assumptionsAbove`: the two kinds are told apart,
 * since a mitigation and an assumption may share an id.
 */
export function recordsOnce(
  rows: readonly ThreatDetail[],
): readonly ThreatDetail[] {
  const mitigationsGiven = new Set<string>();
  const assumptionsGiven = new Set<string>();
  return rows.map(({ mitigations = [], assumptions = [], ...row }) => {
    const mitigation = divided(mitigations, mitigationsGiven);
    const assumption = divided(assumptions, assumptionsGiven);
    return {
      ...row,
      ...(mitigation.above.length === 0
        ? { mitigations }
        : {
            ...(mitigation.full.length === 0
              ? {}
              : { mitigations: mitigation.full }),
            mitigationsAbove: mitigation.above,
          }),
      ...(assumption.above.length === 0
        ? { assumptions }
        : {
            ...(assumption.full.length === 0
              ? {}
              : { assumptions: assumption.full }),
            assumptionsAbove: assumption.above,
          }),
    };
  });
}

/**
 * The methodology and the category of a threat joined by a slash, such as
 * `STRIDE/tampering`. The names are the model's own values rather than the
 * display labels the markdown register writes, and a custom category is
 * named by its own methodology name. The `category` filter of
 * `saer_find` compares a threat's category against this, without case.
 */
export function categoryName(category: ThreatCategory): string {
  return category.methodology === 'custom'
    ? `${category.methodologyName}/${category.category}`
    : `${category.methodology}/${category.category}`;
}

/** A whole threat record as a result carries it, its category as {@link categoryName} names it. */
export const threatRecordSchema = threatSchema.extend({
  category: categoryNameSchema,
});

/** {@link threatRecordSchema} of one threat. */
export function threatRecord(
  threat: Threat,
): z.infer<typeof threatRecordSchema> {
  return { ...threat, category: categoryName(threat.category) };
}

/**
 * The threat `ref` names by id, or else by its number as digits, or the
 * lines refusing a ref that names no threat of the model. An id is tried
 * first, so a model whose threat ids are digits is read by id.
 */
export function threatNamed(
  model: Model,
  ref: string,
): Result.Result<Threat, readonly string[]> {
  const found =
    model.threats.find((threat) => threat.id === ref) ??
    model.threats.find((threat) => String(threat.number) === ref);
  return found === undefined
    ? Result.fail([
        `The model holds no threat ${quotedForTerminal(ref)}, by number or by id.`,
        `It holds ${String(model.threats.length)} threats. Call saer_find for their numbers.`,
      ])
    : Result.succeed(found);
}

/**
 * The line a text result names one threat by: its number, its id and its
 * title. The caller supplies whatever precedes it, an indent or a word.
 */
export function threatHeadingLine(
  threat: Pick<Threat, 'number' | 'id' | 'title'>,
): string {
  return `${String(threat.number)} (${quotedForTerminal(threat.id)}): ${escapedForTerminal(threat.title)}`;
}

/**
 * One threat as the lines a text result carries: a heading line naming it,
 * and one indented line per field the row carries past the heading. The
 * first of them ends by saying where the threat applies to the model.
 */
export function renderThreat(row: ThreatDetail): readonly string[] {
  return [
    `  ${threatHeadingLine(row)}`,
    ...detailLines(row).map((line) => `    ${line}`),
  ];
}

/** What a flag on a threat read means, for the descriptions of the tools that read one. */
export const flagsDescription =
  "A flag says where a threat and its records disagree, for you to act on: `mitigated-without-implemented-work` is a `mitigated` threat with no linked mitigation `implemented` or `verified`, and `rests-on-invalidated-assumption` is a threat with a linked `invalidated` assumption. Flags are derived from threat links on every read, so an assumption's model link raises none, and a flag never changes a threat status.";

/** The flags a threat raises, as the one line a text result carries. */
export function renderFlags(flags: readonly ThreatFlag[]): string {
  return `flags: ${flags.length === 0 ? 'none' : flags.join(', ')}`;
}

function detailLines(row: ThreatDetail): readonly string[] {
  return [
    [
      `status ${row.status}`,
      `severity ${row.severity}`,
      `category ${escapedForTerminal(row.category)}`,
      ...(row.appliesToModel === true ? [appliesToModelQualifier] : []),
      ...(row.linkCount === undefined
        ? []
        : [`links ${String(row.linkCount)}`]),
    ].join(', '),
    `elements: ${quotedList(row.elements)}`,
    ...renderTags(row),
    renderFlags(row.flags ?? []),
    ...(row.description === undefined || row.description.length === 0
      ? []
      : [`description: ${escapedForTerminal(row.description)}`]),
    ...renderLinks(row),
    ...(row.mitigations ?? []).flatMap((mitigation) => {
      const [heading = '', ...prose] = renderMitigation(mitigation);
      return [`mitigation ${heading}`, ...prose];
    }),
    ...(row.assumptions ?? []).flatMap((assumption) => {
      const [heading = '', ...elements] = renderAssumptionLines(
        assumption,
        threatReadQualifiers(assumption),
      );
      return [`assumption ${heading}`, ...elements];
    }),
    ...aboveLine('mitigations', row.mitigationsAbove),
    ...aboveLine('assumptions', row.assumptionsAbove),
  ];
}

function aboveLine(
  records: string,
  ids: readonly string[] | undefined,
): readonly string[] {
  return ids === undefined
    ? []
    : [`${records} given in full above: ${quotedList(ids)}`];
}

function divided<Kept extends { readonly id: string }>(
  records: readonly Kept[],
  given: Set<string>,
): { readonly full: Kept[]; readonly above: Kept['id'][] } {
  const full = records.filter(({ id }) => !given.has(id));
  const above = records.filter(({ id }) => given.has(id));
  full.forEach(({ id }) => given.add(id));
  return { full, above: above.map(({ id }) => id) };
}
