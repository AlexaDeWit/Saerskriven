import { text } from '@saerskriven/i18n';

/**
 * The register's headings, column and field names, and the lines it writes
 * in place of absent content. `field` joins a field's name to its value,
 * both as nodes, so each language places its own punctuation between them.
 * `flow-from-to` and `flow-between` name a flow left unlabelled by its ends,
 * and `free-point` is an end attached to nothing. `whole-model` stands among
 * a threat's elements where the threat applies to the model, and
 * `element-on-diagrams` follows an element placed on more than one diagram
 * with the titles of those diagrams. `links` names a record's links, each
 * written as its label and the host its address names, and `tags` a threat's
 * tags. `see` follows a record already written in full elsewhere in the
 * register and links to that `place`: a threat by its number, or a heading
 * `quoted`. A record with no title is named by its opening words, `quoted`
 * too. `tag-filter` says under the title which tag narrowed the register, and
 * `none-kept` stands for its threats where a tag or a filter left none out of
 * a model that has some.
 */
export const registerMessages = {
  untitled: text(),
  titled: text({ title: 'text' }),
  threat: text({ number: 'text', title: 'text' }),
  'untitled-threat': text({ number: 'text' }),
  number: text(),
  title: text(),
  elements: text(),
  'whole-model': text(),
  'element-on-diagrams': text({ name: 'text', diagrams: 'text' }),
  category: text(),
  severity: text(),
  status: text(),
  flags: text(),
  tags: text(),
  links: text(),
  description: text(),
  field: text({ label: 'node', value: 'node' }),
  none: text(),
  'none-recorded': text(),
  'tag-filter': text({ tag: 'text' }),
  'no-threats': text(),
  'none-kept': text(),
  see: text({ place: 'node' }),
  'place-threat': text({ number: 'text' }),
  quoted: text({ text: 'text' }),
  'flow-from-to': text({ source: 'text', target: 'text' }),
  'flow-between': text({ source: 'text', target: 'text' }),
  'free-point': text(),
  diagrams: text(),
  'diagram-empty': text(),
  'diagram-free-endpoint': text(),
  'diagram-note': text(),
  'diagram-reference': text({ label: 'text' }),
  'diagram-out-of-scope': text({ label: 'text' }),
  'diagram-omitted-boundaries': text({ names: 'text' }),
  'diagram-substituted-references': text({ names: 'text' }),
} as const;
