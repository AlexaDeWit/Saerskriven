import { catalogue } from '@saerskriven/i18n';
import { noticeMessages } from './contract.js';

export const noticeEnCA = catalogue(noticeMessages)('en-CA')({
  problems: 'Problems',
  dismiss: 'Dismiss problem',
  'refusal-details': {
    one: '{count} refusal detail',
    other: '{count} refusal details',
  },
  'operation-refused': 'The model refused the edit.',
  'file-unreachable': 'Saerskriven could not reach the file.',
  'recent-file-gone': 'Saerskriven could not find {name}.',
  'recent-file-dropped': 'It was removed from Recent files.',
  'recovery-rejected': 'Saerskriven rejected the stored recovery snapshot.',
  'recovery-unavailable': 'Local recovery is unavailable.',
  'recovery-not-restored': 'Saerskriven did not restore the last session.',
  'no-format-claimed': 'No format claimed {name}.',
  'formats-tried': 'Saerskriven tried {formats}.',
  'read-limit': '{name} is past a read bound, so nothing read it.',
  'read-limit-detail':
    '{limit}: the bound is {bound}, the file reached {observed}.',
  'malformed-text': '{name} is not valid text of the format that claimed it.',
  'later-format-version': '{name} is from a later release of Saerskriven.',
  'later-format-version-detail':
    'It is Saerskriven YAML version {stated}, and this release reads versions {first} to {last}. Open it in a later release.',
  'invalid-document':
    '{name} is not a valid document of the format that claimed it.',
  'invalid-model':
    '{name} is a valid document, and the model it maps to is not.',
  'link-refused': 'Saerskriven could not open the shared link.',
  'link-too-long':
    'The link is {length} characters, past the {limit} a link may hold.',
  'link-past-read-bound':
    'The model is {size} bytes as text, past the {bound} a read accepts.',
  'link-not-a-link': 'The address holds no shared link.',
  'link-encoding':
    'The link uses encoding {prefix}, which this release of Saerskriven does not read. A later release wrote it.',
  'link-cut-off':
    'The link is cut off or damaged, so it does not hold a whole model.',
  'link-module': 'The module that writes and reads links did not run.',
  'link-too-large': 'The model the link holds is past a read bound.',
  'link-not-a-model': 'The link does not hold a model Saerskriven can read.',
  'snapshot-limit-detail':
    '{limit}: the bound is {bound}, the snapshot reached {observed}.',
  'snapshot-unsupported': 'The stored snapshot is malformed or unsupported.',
  'snapshot-earlier-release':
    'An earlier release of Saerskriven stored this session, in a form this release cannot restore.',
  'snapshot-release':
    'Saerskriven {release} stored this session, in a form this release cannot restore.',
  'snapshot-restore-unfinished':
    'The session could not be shown. Reloading tries it again.',
  'field-not-saved': '{field} was not saved.',
  'refused-character': 'Character {position} is one the model does not accept.',
  'empty-name': 'A name cannot be empty.',
  'op-element-properties': 'The element properties were refused.',
  'op-element-relationships': 'The element has invalid boundary relationships.',
  'op-fragment': 'The copied graph was refused.',
  'op-unknown-diagram': 'The model holds no diagram {id}.',
  'op-duplicate-diagram': 'The model already holds a diagram {id}.',
  'op-empty-title': 'Diagram {id} cannot be left without a title.',
  'op-title-character':
    'The title for diagram {id} carries a character the model does not accept.',
  'op-diagram-not-empty': {
    one: 'Diagram {id} cannot be removed while it holds elements, and it holds {count}.',
    other:
      'Diagram {id} cannot be removed while it holds elements, and it holds {count}.',
  },
  'op-unknown-element': 'The model holds no element {id}.',
  'op-not-on-diagram': 'Diagram {diagram} does not draw element {id}.',
  'op-already-on-diagram': 'Diagram {diagram} already draws element {id}.',
  'op-last-placement':
    'Diagram {diagram} is the last one drawing element {id}. Delete it from the model instead.',
  'op-invalid-placement':
    'Element {id} cannot be drawn on diagram {diagram} with that geometry.',
  'op-several-diagrams':
    'Element {id} is on more than one diagram: {diagrams}.',
  'op-merge-itself': 'Element {id} cannot merge into itself.',
  'op-merge-kinds':
    'Elements {id} and {into} are of different kinds: {kind} and {intoKind}. Only elements of one kind merge.',
  'op-merge-joined':
    'Flow {flow} joins elements {id} and {into}, so they cannot merge.',
  'op-merge-flow-ends':
    'Flows {id} and {into} do not join the same elements in the same direction, so they cannot merge.',
  'op-source-not-away':
    'The source of flow {id} is not drawn away from its element on diagram {diagram}.',
  'op-target-not-away':
    'The target of flow {id} is not drawn away from its element on diagram {diagram}.',
  'op-unknown-threat': 'The model holds no threat {id}.',
  'op-unknown-mitigation': 'The model holds no mitigation {id}.',
  'op-unknown-assumption': 'The model holds no assumption {id}.',
  'op-duplicate-element': 'The model already holds an element {id}.',
  'op-duplicate-threat': 'The model already holds a threat {id}.',
  'op-duplicate-mitigation': 'The model already holds a mitigation {id}.',
  'op-duplicate-assumption': 'The model already holds an assumption {id}.',
  'op-mitigation-without-threat':
    'The mitigation {id} links no threat, and a mitigation is added on a threat.',
  'op-assumption-without-threat':
    'The assumption {id} links no threat, and an assumption is added on a threat.',
  'op-assumption-without-reference':
    'The assumption {id} links no threat and no element, and does not apply to the model.',
  'op-reused-number': 'Threat number {number} was issued already.',
  'op-changed-number':
    'Threat {id} cannot take number {number}, a number being issued once.',
  'op-source-endpoint': 'The flow’s source names {id}, which cannot be one.',
  'op-target-endpoint': 'The flow’s target names {id}, which cannot be one.',
  'op-not-resizable': 'Element {id} has no size to set.',
  'op-not-note': 'Element {id} is not a canvas note.',
  'op-not-flow': 'Element {id} is not a flow.',
  'op-not-box-element':
    'Diagram {diagram} does not draw element {id} as a box: only an actor, process, store, note or trust boundary drawn as a box can be laid out.',
  'op-not-flow-anchor':
    'Element {id} cannot take a flow end: only an actor, process or store can.',
  'op-not-trust-boundary': 'Element {id} is not a trust boundary.',
  'op-empty-name': 'Element {id} cannot be left without a name.',
  'op-element-character':
    'The text for element {id} carries a character the model does not accept.',
  'op-model-title-character':
    'The model title carries a character the model does not accept.',
  'op-model-owner-character':
    'The model owner carries a character the model does not accept.',
  'op-model-description-character':
    'The model description carries a character the model does not accept.',
  'op-contributor-character':
    'Entry {entry} of the contributors carries a character the model does not accept.',
  'accent-not-kept':
    'No accent given: a {format} file does not keep {features}. Convert to a Saerskriven model to give accents.',
  'merge-not-kept':
    'Nothing merged: a {format} file does not keep {features}. Convert to a Saerskriven model to merge them.',
  'paste-not-kept':
    'Nothing pasted: a {format} file does not keep {features}. Convert to a Saerskriven model to paste it.',
});
