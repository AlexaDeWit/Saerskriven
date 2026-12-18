import { plural, text } from '@saerskriven/i18n';

const endpoint = { flow: 'text', element: 'text' } as const;

/**
 * The reports under the chrome card: what a file crossing cost or converted,
 * the notice a file opens with when Saerskriven does not write its format,
 * what an export left out or could not do, the file types an export offers,
 * and the link Share or Share diagram copied or could not write, with the
 * counts a one-diagram link words what it leaves out with.
 */
export const reportMessages = {
  region: text(),
  converted: text(),
  opened: text(),
  'opened-read-only': text({ format: 'text' }),
  saved: text(),
  'dismiss-report': text(),
  'dismiss-export': text(),
  'write-refused': text(),
  'compiler-unavailable': text(),
  'rasterizer-unavailable': text(),
  'asset-answered': text({ url: 'text', status: 'text' }),
  'face-missing': text({ face: 'text' }),
  'compile-refused': text(),
  'no-pdf': text(),
  'draw-refused': text(),
  shared: plural('length'),
  'shared-disclosure': text(),
  'share-too-large': text(),
  'share-refused': text(),
  'share-clipboard-refused': text(),
  'dismiss-share': text(),
  'shared-diagram': plural('length', { diagram: 'text' }),
  'shared-diagram-left-out': text({ items: 'list' }),
  'shared-diagram-model-wide': text({ items: 'list' }),
  'shared-diagram-freed-ends': plural('count'),
  'shared-diagram-disclosure': text(),
  'count-other-diagrams': plural('count'),
  'count-elements': plural('count'),
  'count-threats': plural('count'),
  'count-mitigations': plural('count'),
  'count-assumptions': plural('count'),
  unplaced: text(),
  'unplaced-source': text(endpoint),
  'unplaced-target': text(endpoint),
  'svg-file': text(),
  'png-file': text(),
  'markdown-file': text(),
  'typst-file': text(),
  'pdf-file': text(),
} as const;
