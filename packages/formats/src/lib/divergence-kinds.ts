import { z } from 'zod';
import type { DivergenceCode } from './divergence-detail.js';
import {
  reasonPhrases,
  renderDivergence,
  type Divergence,
  type DivergenceReason,
} from './divergence.js';

/**
 * How much of its list a conversion reports: `kinds` for one line per kind of
 * divergence, or `full` for one line per divergence.
 */
export const divergenceReportSchema = z.enum(['kinds', 'full']);

/** How much of its list a conversion reports. */
export type DivergenceReport = z.infer<typeof divergenceReportSchema>;

/**
 * One line of a conversion's report: the code it is about, how many
 * divergences it stands for, and its text.
 */
export type DivergenceKind = {
  readonly code: DivergenceCode;
  readonly count: number;
  readonly text: string;
};

/**
 * The divergences as the lines a conversion reports, in the order each first
 * appears. Under `kinds`, the entries sharing a code and a reason make one
 * line, worded once with their count and naming none of their records. An
 * entry alone of its kind, and every entry under `full`, keeps the line
 * `renderDivergences` gives it. The wording is an interface, as it is
 * there.
 */
export function divergenceKinds(
  divergences: readonly Divergence[],
  report: DivergenceReport,
): readonly DivergenceKind[] {
  return report === 'full'
    ? divergences.map(alone)
    : [...grouped(divergences).values()].map((group) =>
        group.others.length === 0
          ? alone(group.first)
          : together(group.first, group.others.length + 1),
      );
}

/** Whether a line stands for more than one divergence, so the full list says more. */
export function groupsAny(
  kinds: readonly Pick<DivergenceKind, 'count'>[],
): boolean {
  return kinds.some(({ count }) => count > 1);
}

type Group = { readonly first: Divergence; readonly others: Divergence[] };

function grouped(
  divergences: readonly Divergence[],
): ReadonlyMap<string, Group> {
  const groups = new Map<string, Group>();
  for (const divergence of divergences) {
    const kind = `${divergence.detail.code} ${divergence.reason}`;
    const group = groups.get(kind);
    if (group === undefined) {
      groups.set(kind, { first: divergence, others: [] });
    } else {
      group.others.push(divergence);
    }
  }
  return groups;
}

function alone(divergence: Divergence): DivergenceKind {
  return {
    code: divergence.detail.code,
    count: 1,
    text: renderDivergence(divergence),
  };
}

function together(
  { detail: { code }, reason }: Divergence,
  count: number,
): DivergenceKind {
  return {
    code,
    count,
    text: `${String(count)} ${kindPhrases[code]} (${kindReasons[reason]})`,
  };
}

const kindReasons: Record<DivergenceReason, string> = {
  ...reasonPhrases,
  undeclared:
    'this version of saer cannot keep them, and rewriting the file refuses to drop them unless told to',
};

/* Each phrase names what one entry is about, which is not always one record: a
   mitigation on three threats can make three entries. */
const kindPhrases: Record<DivergenceCode, string> = {
  'release-restamped':
    'release stamps in the source, each replaced by the release this codec writes',
  'threat-mark-raised-by-issue':
    'threat high-water marks, raised to cover a number this write issued',
  'threat-mark-raised-to-issued':
    'threat high-water marks, raised to the highest number the model has issued',
  'diagram-mark-raised-by-issue':
    'diagram high-water marks, raised to cover a number this write issued',
  'diagram-mark-raised-to-issued':
    'diagram high-water marks, raised to the highest number the model has issued',
  'assumption-unrecorded': 'assumptions, dropped whole',
  'diagram-discarded': 'diagrams the source document held',
  'threat-copy-detached':
    'copies of a threat the source document nested under a cell the model no longer attaches it to',
  'threat-discarded':
    'threats the source document nested under a cell the model kept',
  'note-name-dropped':
    "drawings of a note, each written with the note's text and without its name",
  'scope-marking-dropped':
    'drawings of a note or a trust boundary, each written without its out-of-scope marking',
  'accents-dropped': 'sets of element accents',
  'links-dropped': 'records whose links are dropped',
  'tags-dropped': 'records whose tags are dropped',
  'accent-unknown': 'element accents the model has no key for',
  'assumption-element-links-unknown':
    'assumptions whose links to elements the file does not hold are dropped',
  'cell-reshaped':
    'cells that now draw another kind, without what the source held on them',
  'size-raised': "element sizes raised to the format's minimum",
  'diagram-name-numbered': 'diagram ids, each written as a number',
  'cell-discarded': 'cells the source document held',
  'threat-attachment-stray':
    'threat attachments to anything but an actor, a process, a store or a flow',
  'threat-unplaceable':
    'threats attached to nothing the format nests a threat under, dropped whole',
  'threat-model-link-dropped': 'threat links to the whole model',
  'threat-split-across-elements':
    'threats, each written once under each of several elements',
  'element-split-across-diagrams':
    'elements, each written as a cell of its own on every diagram that draws it',
  'flow-end-drawn-away-freed':
    'flow ends at an element their diagram does not draw, each written as a free end',
  'relationships-off-diagram-dropped':
    'cells whose relationships to elements of other diagrams are dropped',
  'threat-category-unnamed':
    "threats in a category Threat Dragon's own labels do not name",
  'mitigation-records-merged':
    'threats whose mitigations are merged into one text, which reads back as one record with no title',
  'mitigation-title-merged':
    'threats whose mitigation title is written into their one mitigation text, which reads back as one record with no title',
  'mitigation-empty-dropped':
    'links from a threat to a mitigation with no title and no text, which write nothing',
  'mitigation-status-dropped':
    "mitigation statuses under a threat, each reading back as that threat's status gives it",
  'mitigation-unlinked': 'mitigations linked to no threat the format holds',
  'mitigation-split-across-threats':
    'mitigations, each written into the text of several threats',
  'threat-status-unmapped': 'threats with a status the model has no state for',
  'threat-severity-unmapped':
    'threats with a severity the model has no level for',
  'threat-category-eop-suit':
    'threats with an Elevation of Privilege card, of which the model holds the suit alone',
  'threat-category-unmapped':
    "threats in a category no language of Threat Dragon's names",
  'key-undeclared': 'keys the format does not declare',
  'otm-threat-split':
    'further occurrences of a threat, each imported as a threat record of its own',
  'otm-threat-undecided':
    'threats imported with undecided severity and an unspecified category',
  'otm-threat-status-unmapped':
    'threat statuses imported as open, with supplied status text kept in the description',
  'otm-mitigation-split':
    'further occurrences of a mitigation, each imported as a mitigation record of its own',
  'otm-mitigation-status-retained':
    'mitigations imported as proposed, with supplied status text kept in the description',
  'otm-mitigation-unlinked':
    'mitigations that name no threat, each now a line of the model description',
  'otm-assets-as-descriptions':
    'sets of assets that become descriptions on flows and components',
  'otm-components-as-processes':
    'sets of component types that become process nodes, kept in the descriptions',
  'otm-geometry-generated':
    'elements given generated geometry where the source has none',
  'tmbom-threats-undecided':
    'sets of threats imported as open with undecided severity and an unspecified category',
  'tmbom-control-proposed':
    'controls imported as proposed, with their original status kept in the description',
  'tmbom-control-unlinked':
    'controls that name no threat, each now a line of the model description',
  'tmbom-geometry-generated':
    'diagrams given generated geometry grouped by source trust zone',
  'tmbom-flow-fields-as-prose':
    'sets of flow encryption and sensitivity fields kept as prose in the flow descriptions',
  'tmbom-data-set-as-prose':
    'data sets that become prose on their stores, no longer shared',
  'tmbom-data-set-dropped': 'data sets with no store placement, not retained',
  'field-not-retained': 'source fields the import does not retain',
};
