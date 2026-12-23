import { catalogue } from '@saerskriven/i18n';
import { divergenceMessages } from './contract.js';

export const divergenceEnCA = catalogue(divergenceMessages)('en-CA')({
  line: '{subject}: {detail}',
  repeated: { one: '{line}', other: '{line}, {count} times' },
  kept: '{line}. Saving back keeps it.',
  threat: 'threat {number} "{title}"',
  'threat-untitled': 'threat {number}',
  'subject-threat': 'Threat {number} "{title}"',
  'subject-threat-untitled': 'Threat {number}',
  'subject-actor': 'Actor',
  'subject-actor-named': 'Actor "{name}"',
  'subject-process': 'Process',
  'subject-process-named': 'Process "{name}"',
  'subject-store': 'Store',
  'subject-store-named': 'Store "{name}"',
  'subject-flow': 'Flow',
  'subject-flow-named': 'Flow "{name}"',
  'subject-text': 'Text',
  'subject-text-named': 'Text "{name}"',
  'subject-trust-boundary': 'Trust boundary',
  'subject-trust-boundary-named': 'Trust boundary "{name}"',
  'subject-mitigation': 'Mitigation "{title}"',
  'subject-mitigation-titled-on': 'Mitigation "{title}" on {threat}',
  'subject-mitigation-on': 'Mitigation on {threat}',
  'subject-mitigation-untitled': 'Mitigation',
  'subject-assumption-on': 'Assumption on {threat}',
  'subject-assumption-on-model': 'Assumption on the model',
  'subject-assumption': 'Assumption',
  'whole-threat': 'the whole threat',
  'whole-mitigation': 'the whole mitigation',
  'whole-assumption': 'the whole assumption',
  'split-into-copies': {
    one: 'one record, now {count} copy',
    other: 'one record, now {count} copies',
  },
  'element-split-across-diagrams':
    'one element, now a copy on each of {diagrams}',
  'flow-end-drawn-away-freed': 'its end at {name} on {diagram}, now a free end',
  'relationships-off-diagram-dropped': {
    one: 'its link on {diagram} to {count} element on another diagram',
    other: 'its links on {diagram} to {count} elements on other diagrams',
  },
  'note-name-dropped': 'its name',
  'scope-marking-dropped': 'its out-of-scope marking',
  'links-dropped': { one: 'its link', other: 'its {count} links' },
  'tags-dropped': { one: 'its tag', other: 'its {count} tags' },
  'accents-dropped': {
    one: 'The accent on {count} element',
    other: 'The accents on {count} elements',
  },
  'accent-unknown': 'its accent "{accent}"',
  'assumption-element-links-unknown': {
    one: 'its link to {elements}, which names no element in the file',
    other: 'its links to {elements}, which name no element in the file',
  },
  'size-raised':
    'its size {width} × {height}, now {writtenWidth} × {writtenHeight}',
  'threat-attachment-stray-text': 'its attachment to the text',
  'threat-attachment-stray-text-named': 'its attachment to the text "{name}"',
  'threat-attachment-stray-trust-boundary':
    'its attachment to the trust boundary',
  'threat-attachment-stray-trust-boundary-named':
    'its attachment to the trust boundary "{name}"',
  'threat-attachment-stray-unknown': 'its attachment to a missing element',
  'threat-model-link-dropped': 'its attachment to the whole model',
  'threat-category-unnamed': 'its category, which reopens as a custom one',
  'mitigation-records-merged': {
    one: 'its {count} mitigation, now one without a title',
    other: 'its {count} mitigations, now one without a title',
  },
  'mitigation-title-merged': 'its mitigation title, now part of the text',
  'mitigation-status-dropped': '{status}, reopens as {inferred}',
  'threat-status-unmapped': 'its status "{status}"',
  'threat-severity-unmapped': 'its severity "{severity}"',
  'threat-category-eop-suit': 'its Elevation of Privilege card',
  'threat-category-unmapped':
    'its category "{category}", read as a custom category',
  'key-undeclared': 'Key {path}: not read',
  'otm-threat-split': 'copied for another occurrence',
  'otm-threat-status-unmapped':
    'its status "{status}", read as open and kept in its description',
  'otm-mitigation-split': 'copied for another occurrence',
  'otm-mitigation-status-retained':
    'its status "{status}", read as proposed and kept in its description',
  'otm-mitigation-unlinked':
    'Mitigation "{id}": on no threat, now a line of the model description',
  'otm-assets-as-descriptions':
    'Assets: now descriptions on flows and components, no longer shared',
  'otm-components-as-processes':
    'Component types: now processes, kept in the descriptions',
  'tmbom-control-proposed':
    'its status, read as proposed and kept in its description',
  'tmbom-control-unlinked':
    'Control "{name}": on no threat, now a line of the model description',
  'tmbom-flow-fields-as-prose':
    'Flow encryption and sensitivity: now description text',
  'tmbom-data-set-as-prose':
    'Data set "{name}": now text on its stores, no longer shared',
  'tmbom-data-set-dropped': 'Data set "{name}": on no store, not read',
  'field-not-retained': 'Field {path}: not read',
  'counted-kind': '{kind}: {count}',
  'kept-kind': '{line}. Saving back keeps them.',
  'kind-assumption-unrecorded': 'Assumptions',
  'kind-note-name-dropped': 'Names of texts, once per diagram',
  'kind-scope-marking-dropped': 'Out-of-scope markings, once per diagram',
  'kind-links-dropped': 'Records whose links are lost',
  'kind-tags-dropped': 'Records whose tags are lost',
  'kind-accents-dropped': 'Accents',
  'kind-accent-unknown': 'Unknown accents on elements',
  'kind-assumption-element-links-unknown':
    'Assumptions linked to elements missing from the file',
  'kind-size-raised': "Sizes raised to the format's smallest",
  'kind-threat-attachment-stray':
    'Threat attachments the format has no place for',
  'kind-threat-unplaceable': 'Whole threats',
  'kind-threat-model-link-dropped': 'Threat attachments to the whole model',
  'kind-threat-split-across-elements': 'Threats copied under several elements',
  'kind-element-split-across-diagrams':
    'Elements copied onto each of their diagrams',
  'kind-flow-end-drawn-away-freed':
    'Flow ends that become free ends, once per diagram',
  'kind-relationships-off-diagram-dropped':
    'Elements whose links to other diagrams are lost, once per diagram',
  'kind-threat-category-unnamed':
    'Threats whose category reopens as a custom one',
  'kind-mitigation-records-merged':
    'Threats whose mitigations become one without a title',
  'kind-mitigation-title-merged':
    'Threats whose mitigation title is now part of the text',
  'kind-mitigation-empty-dropped': 'Empty mitigations, once per threat',
  'kind-mitigation-status-dropped':
    'Mitigation statuses that reopen as another, once per threat',
  'kind-mitigation-unlinked': 'Whole mitigations',
  'kind-mitigation-split-across-threats':
    'Mitigations copied onto several threats',
  'kind-threat-status-unmapped': 'Threats with an unknown status',
  'kind-threat-severity-unmapped': 'Threats with an unknown severity',
  'kind-threat-category-eop-suit':
    'Threats with an Elevation of Privilege card',
  'kind-threat-category-unmapped':
    'Threats whose category is read as a custom one',
  'kind-key-undeclared': 'Keys not read',
  'kind-otm-threat-split': 'Threat copies for other occurrences',
  'kind-otm-threat-status-unmapped':
    'Threat statuses read as open and kept in the descriptions',
  'kind-otm-mitigation-split': 'Mitigation copies for other occurrences',
  'kind-otm-mitigation-status-retained':
    'Mitigation statuses read as proposed and kept in the descriptions',
  'kind-otm-mitigation-unlinked':
    'Mitigations on no threat, now lines of the model description',
  'kind-otm-assets-as-descriptions': 'Assets, now descriptions',
  'kind-otm-components-as-processes': 'Component types, now processes',
  'kind-tmbom-control-proposed':
    'Control statuses read as proposed and kept in the descriptions',
  'kind-tmbom-control-unlinked':
    'Controls on no threat, now lines of the model description',
  'kind-tmbom-flow-fields-as-prose':
    'Flow encryption and sensitivity, now description text',
  'kind-tmbom-data-set-as-prose': 'Data sets, now text on their stores',
  'kind-tmbom-data-set-dropped': 'Data sets on no store, not read',
  'kind-field-not-retained': 'Fields not read',
});
