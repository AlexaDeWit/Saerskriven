import { z } from 'zod';
import type { Divergence } from './divergence.js';
import type { DivergenceCode } from './divergence-detail.js';

/**
 * The parts of the model a format may keep or not, one for each row of the
 * table in [what each format keeps](../../../../docs/formats.md), in its order.
 */
export const modelFeatureSchema = z.enum([
  'elements-and-flows',
  'security-facts',
  'note-names-and-scope',
  'diagrams',
  'positions',
  'waypoints',
  'small-sizes',
  'pinned-sides',
  'shared-elements',
  'away-ends',
  'cross-diagram-relationships',
  'accents',
  'threats',
  'threats-on-boundaries-and-notes',
  'model-wide-threats',
  'mitigation-records',
  'assumptions',
  'links',
  'tags',
  'model-metadata',
  'undeclared-keys',
  'foreign-fields',
]);

/** One part of the model a format may keep or not. */
export type ModelFeature = z.infer<typeof modelFeatureSchema>;

/**
 * How a format keeps a feature: `kept` as the model holds it, `approximate`
 * in another form, `dropped` not at all, and `absent` where the format has
 * nothing of the kind. These are the table's Kept, Approx., Dropped and n/a.
 */
export const keepingSchema = z.enum([
  'kept',
  'approximate',
  'dropped',
  'absent',
]);

/** How a format keeps a feature. */
export type Keeping = z.infer<typeof keepingSchema>;

/**
 * How a format keeps one feature, and the codes a write in that format
 * reports where it does not keep that feature as designed. A feature kept in
 * another form with no report, such as a rounded coordinate, reports nothing,
 * and so does every feature of a format no codec writes.
 */
export type FeatureKeeping = {
  readonly keeps: Keeping;
  readonly reports: readonly DivergenceCode[];
};

/**
 * What a format keeps of each feature of the model. A codec that writes
 * carries one, so a format cannot be written before it declares what it
 * keeps.
 */
export type FormatCapabilities = {
  readonly [Feature in ModelFeature]: FeatureKeeping;
};

/**
 * The features a write in this format does not keep as designed: those it
 * drops or approximates and names in its report. An edit that makes the
 * model hold one of them makes a file this format cannot write as the model
 * holds it. Every other feature is written as designed, a rounded coordinate
 * included.
 */
export function featuresNotKept(
  capabilities: FormatCapabilities,
): readonly ModelFeature[] {
  return modelFeatureSchema.options.filter((feature) =>
    notKept(capabilities[feature]),
  );
}

/** Whether a write in this format keeps `feature` as designed. */
export function keepsAsDesigned(
  capabilities: FormatCapabilities,
  feature: ModelFeature,
): boolean {
  return !notKept(capabilities[feature]);
}

/**
 * The features `divergences` say a write did not keep as designed, once each
 * and in the table's order. A code two features report names both.
 */
export function featuresLostBy(
  capabilities: FormatCapabilities,
  divergences: readonly Divergence[],
): readonly ModelFeature[] {
  const codes = new Set<DivergenceCode>(
    divergences.map((divergence) => divergence.detail.code),
  );
  return featuresNotKept(capabilities).filter((feature) =>
    capabilities[feature].reports.some((code) => codes.has(code)),
  );
}

/**
 * Whether a divergence is one a write reports where it does not keep a
 * feature as designed.
 */
export function losesFeature(
  capabilities: FormatCapabilities,
  divergence: Divergence,
): boolean {
  return featuresNotKept(capabilities).some((feature) =>
    capabilities[feature].reports.includes(divergence.detail.code),
  );
}

/**
 * A feature in English, as the CLI and the MCP server name it where a format
 * does not keep it. A reader that phrases a feature itself, as the studio
 * does, uses the key instead.
 */
export function featureText(feature: ModelFeature): string {
  return featureTexts[feature];
}

const featureTexts: Record<ModelFeature, string> = {
  'elements-and-flows': 'elements and flows',
  'security-facts': 'security facts',
  'note-names-and-scope':
    'the name of a text note, or the scope of a note or a trust boundary',
  diagrams: 'a diagram id that is not a whole number',
  positions: 'positions',
  waypoints: 'bends',
  'small-sizes': 'a width or a height under 10',
  'pinned-sides': 'pinned sides of flow ends',
  'shared-elements': 'an element on more than one diagram',
  'away-ends': 'a flow end drawn away from its element',
  'cross-diagram-relationships': "a relationship to another diagram's element",
  accents: 'accents',
  threats: 'a PLOT4ai category',
  'threats-on-boundaries-and-notes': 'a threat on a trust boundary or a note',
  'model-wide-threats': 'a threat on the whole model or on no element',
  'mitigation-records':
    "a mitigation's title, a status its threat's status does not give, an empty mitigation, a mitigation on no threat or on more than one, or more than one mitigation on a threat",
  assumptions: 'assumptions',
  links: 'links',
  tags: 'tags',
  'model-metadata': 'model metadata',
  'undeclared-keys': 'keys this release does not declare',
  'foreign-fields': "the format's own fields",
};

/** Saerskriven YAML's declaration: it keeps everything the model holds. */
export const saerskrivenYamlCapabilities: FormatCapabilities = {
  'elements-and-flows': kept(),
  'security-facts': kept(),
  'note-names-and-scope': kept(),
  diagrams: kept(),
  positions: kept(),
  waypoints: kept(),
  'small-sizes': kept(),
  'pinned-sides': kept(),
  'shared-elements': kept(),
  'away-ends': kept(),
  'cross-diagram-relationships': kept(),
  accents: kept(),
  threats: kept(),
  'threats-on-boundaries-and-notes': kept(),
  'model-wide-threats': kept(),
  'mitigation-records': kept(),
  assumptions: kept(),
  links: kept(),
  tags: kept(),
  'model-metadata': kept(),
  'undeclared-keys': unreported('dropped'),
  'foreign-fields': unreported('absent'),
};

/** A feature kept as the model holds it. */
export function kept(): FeatureKeeping {
  return { keeps: 'kept', reports: [] };
}

/** A feature a write keeps in some way without naming what it changes. */
export function unreported(keeps: Keeping): FeatureKeeping {
  return { keeps, reports: [] };
}

/** A feature a write drops, named by `reports`. */
export function dropped(
  ...reports: readonly [DivergenceCode, ...DivergenceCode[]]
): FeatureKeeping {
  return { keeps: 'dropped', reports };
}

/** A feature a write keeps in another form, named by `reports`. */
export function approximated(
  ...reports: readonly [DivergenceCode, ...DivergenceCode[]]
): FeatureKeeping {
  return { keeps: 'approximate', reports };
}

function notKept({ keeps, reports }: FeatureKeeping): boolean {
  return (keeps === 'dropped' || keeps === 'approximate') && reports.length > 0;
}
