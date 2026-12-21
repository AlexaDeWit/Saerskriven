import {
  approximated,
  dropped,
  kept,
  unreported,
  type FormatCapabilities,
} from './capabilities.js';

/**
 * What a Threat Dragon v2 write keeps of each feature, and the codes it
 * reports for each it does not keep as designed. A position and a diagram's
 * place in the file are rounded or renumbered: the first with no report, the
 * second named.
 */
export const threatDragonCapabilities: FormatCapabilities = {
  'elements-and-flows': kept(),
  'security-facts': kept(),
  'note-names-and-scope': dropped('note-name-dropped', 'scope-marking-dropped'),
  diagrams: approximated('diagram-name-numbered'),
  positions: unreported('approximate'),
  waypoints: kept(),
  'small-sizes': approximated('size-raised'),
  'pinned-sides': kept(),
  'shared-elements': approximated('element-split-across-diagrams'),
  'away-ends': approximated('flow-end-drawn-away-freed'),
  'cross-diagram-relationships': dropped('relationships-off-diagram-dropped'),
  accents: dropped('accents-dropped'),
  threats: approximated('threat-category-unnamed'),
  'threats-on-boundaries-and-notes': dropped('threat-attachment-stray'),
  'model-wide-threats': dropped(
    'threat-model-link-dropped',
    'threat-unplaceable',
  ),
  'mitigation-records': approximated(
    'mitigation-records-merged',
    'mitigation-title-merged',
    'mitigation-empty-dropped',
    'mitigation-status-dropped',
    'mitigation-unlinked',
    'mitigation-split-across-threats',
  ),
  assumptions: dropped('assumption-unrecorded'),
  links: dropped('links-dropped'),
  tags: dropped('tags-dropped'),
  'model-metadata': kept(),
  'undeclared-keys': unreported('dropped'),
  'foreign-fields': kept(),
};
