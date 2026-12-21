import { catalogue } from '@saerskriven/i18n';
import { reportMessages } from './contract.js';

export const reportsEnCA = catalogue(reportMessages)('en-CA')({
  region: 'File reports',
  converted: 'Converted on opening:',
  opened: 'Not shown in the studio:',
  'opened-read-only':
    '{format} opens as a new model. Saerskriven does not write {format}, so Save makes a Saerskriven file. The opened file stays as it is.',
  saved: 'Not kept by this save:',
  'convert-region': 'Conversion offer',
  'convert-offer':
    '{format} files cannot keep everything a Saerskriven model holds, so the studio leaves these off while this file is open: {features}.',
  'convert-offer-save':
    'Convert makes it a Saerskriven model and asks where to save it, beside this file, which stays as it is.',
  'dismiss-convert': 'Dismiss conversion offer',
  'dismiss-report': 'Dismiss report',
  'dismiss-export': 'Dismiss export report',
  'write-refused': 'Saerskriven could not write the export.',
  'compiler-unavailable': 'Saerskriven could not load the PDF compiler.',
  'rasterizer-unavailable': 'Saerskriven could not load the SVG rasterizer.',
  'asset-answered': '{url} answered {status}.',
  'face-missing': 'This studio build holds no {face}, which text is set in.',
  'compile-refused': 'Saerskriven could not compile the PDF.',
  'no-pdf': 'The Typst compiler produced no PDF.',
  'draw-refused': 'Saerskriven could not draw the PNG.',
  shared: {
    one: 'The link to the model is on the clipboard, {length} character long.',
    other:
      'The link to the model is on the clipboard, {length} characters long.',
  },
  'shared-disclosure': 'Anyone who holds the link can read the whole model.',
  'share-too-large':
    'The model is too large for a link. Save it as a file to share it.',
  'share-refused': 'Saerskriven could not write the link.',
  'share-clipboard-refused':
    'The browser did not let Saerskriven put the link on the clipboard.',
  'dismiss-share': 'Dismiss link report',
  'shared-diagram': {
    one: 'The link to diagram {diagram} is on the clipboard, {length} character long.',
    other:
      'The link to diagram {diagram} is on the clipboard, {length} characters long.',
  },
  'shared-diagram-left-out': 'The link leaves out {items}.',
  'shared-diagram-model-wide':
    'The link also carries what applies to the whole model: {items}.',
  'shared-diagram-freed-ends': {
    one: '{count} flow end attached to an element on another diagram is a free end in the link, where it was drawn.',
    other:
      '{count} flow ends attached to elements on other diagrams are free ends in the link, where they were drawn.',
  },
  'shared-diagram-disclosure':
    'Anyone who holds the link can read everything it carries.',
  'count-other-diagrams': {
    one: '{count} other diagram',
    other: '{count} other diagrams',
  },
  'count-elements': { one: '{count} element', other: '{count} elements' },
  'count-threats': { one: '{count} threat', other: '{count} threats' },
  'count-mitigations': {
    one: '{count} mitigation',
    other: '{count} mitigations',
  },
  'count-assumptions': {
    one: '{count} assumption',
    other: '{count} assumptions',
  },
  unplaced:
    'A flow endpoint names an element the canvas draws as no box, so its flow is not in the drawing.',
  'unplaced-source': 'The source of flow {flow} names {element}.',
  'unplaced-target': 'The target of flow {flow} names {element}.',
  'svg-file': 'SVG image',
  'png-file': 'PNG image',
  'markdown-file': 'Markdown document',
  'typst-file': 'Typst document',
  'pdf-file': 'PDF document',
});
