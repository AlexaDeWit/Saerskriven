import { kept, unreported, type FormatCapabilities } from './capabilities.js';
import type { ImportFormat } from './import-format.js';

/**
 * What reading an OTM file gives the model of each feature. No codec writes
 * OTM, so nothing is reported for a write.
 */
export const otmCapabilities: FormatCapabilities = {
  'elements-and-flows': unreported('approximate'),
  'security-facts': unreported('dropped'),
  'note-names-and-scope': unreported('absent'),
  diagrams: kept(),
  positions: kept(),
  waypoints: unreported('absent'),
  'small-sizes': kept(),
  'pinned-sides': unreported('absent'),
  'shared-elements': kept(),
  'away-ends': kept(),
  'cross-diagram-relationships': unreported('absent'),
  accents: unreported('absent'),
  threats: unreported('approximate'),
  'threats-on-boundaries-and-notes': unreported('absent'),
  'model-wide-threats': kept(),
  'mitigation-records': unreported('approximate'),
  assumptions: unreported('absent'),
  links: unreported('absent'),
  tags: kept(),
  'model-metadata': kept(),
  'undeclared-keys': unreported('dropped'),
  'foreign-fields': unreported('approximate'),
};

/**
 * What reading a TM-BOM file gives the model of each feature. No codec
 * writes TM-BOM, so nothing is reported for a write.
 */
export const tmbomCapabilities: FormatCapabilities = {
  'elements-and-flows': kept(),
  'security-facts': unreported('approximate'),
  'note-names-and-scope': unreported('absent'),
  diagrams: unreported('approximate'),
  positions: unreported('absent'),
  waypoints: unreported('absent'),
  'small-sizes': unreported('absent'),
  'pinned-sides': unreported('absent'),
  'shared-elements': unreported('absent'),
  'away-ends': unreported('absent'),
  'cross-diagram-relationships': unreported('absent'),
  accents: unreported('absent'),
  threats: unreported('approximate'),
  'threats-on-boundaries-and-notes': unreported('absent'),
  'model-wide-threats': kept(),
  'mitigation-records': unreported('approximate'),
  assumptions: kept(),
  links: unreported('absent'),
  tags: unreported('absent'),
  'model-metadata': kept(),
  'undeclared-keys': unreported('dropped'),
  'foreign-fields': unreported('approximate'),
};

/** The declaration of each format an import reads and no codec writes. */
export const importCapabilities = {
  otm: otmCapabilities,
  tmbom: tmbomCapabilities,
} as const satisfies Record<ImportFormat, FormatCapabilities>;
