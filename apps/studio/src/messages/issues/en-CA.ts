import { catalogue } from '@saerskriven/i18n';
import { issueMessages } from './contract.js';

export const issuesEnCA = catalogue(issueMessages)('en-CA')({
  line: '{path}: {detail}',
  'line-record': '{path} (id {id}): {detail}',
  'line-root': 'the whole document: {detail}',
  'kind-string': 'a text',
  'kind-number': 'a number',
  'kind-integer': 'a whole number',
  'kind-boolean': 'a true or false value',
  'kind-array': 'a list',
  'kind-object': 'an object',
  'kind-date': 'a date',
  'kind-null': 'the null value',
  'kind-undefined': 'a missing value',
  'kind-other': 'a value of another kind',
  'format-regex': 'the text does not match the pattern the schema declares',
  'format-url': 'the text is not a web address',
  'format-date': 'the text is not an ISO date',
  'format-datetime': 'the text is not an ISO date and time',
  'format-other': 'the text does not match the format the schema declares',
  'type-mismatch': 'should be {expected} but is {received}',
  'value-unexpected': 'expected one of {values}',
  'option-unmatched': 'no declared option accepts this value',
  'too-small-characters': {
    one: 'expected at least {bound} character',
    other: 'expected at least {bound} characters',
  },
  'too-small-items': {
    one: 'expected at least {bound} entry',
    other: 'expected at least {bound} entries',
  },
  'too-small-value': 'expected at least {bound}',
  'too-small-above': 'expected more than {bound}',
  'too-big-characters': {
    one: 'expected at most {bound} character',
    other: 'expected at most {bound} characters',
  },
  'too-big-items': {
    one: 'expected at most {bound} entry',
    other: 'expected at most {bound} entries',
  },
  'too-big-value': 'expected at most {bound}',
  'too-big-below': 'expected less than {bound}',
  'value-refused': 'the value is not accepted here',
  'operation-unknown': 'no operation of this server applies it',
  'text-character-refused': 'the text carries a character the model refuses',
  'link-label-refused': 'a link’s label must be one line holding text',
  'link-url-refused':
    'a link’s address must be an http or https address with no user name or password',
  'tag-refused':
    'a tag must be one line of at most 64 characters holding text, with no space at either end',
  'tag-repeated': 'an element or a threat carries each tag once',
  'element-kind-changed': 'the properties must match the element kind',
  'duplicate-element-id':
    'the element id "{id}" is already used, and element ids are unique across the model',
  'duplicate-diagram-id':
    'the diagram id "{id}" is already used, and diagram ids are unique across the model',
  'placement-element-unknown':
    'the diagram places "{id}", which names no element of the model',
  'duplicate-placement':
    'the element "{id}" is placed a second time on one diagram, and an element is drawn at most once on each',
  'placement-geometry-mismatch':
    'the placement of "{id}" does not hold the geometry its kind takes',
  'element-unplaced': 'the element "{id}" is placed on no diagram',
  'duplicate-threat-id':
    'the threat id "{id}" is already used, and threat ids are unique among threats',
  'duplicate-mitigation-id':
    'the mitigation id "{id}" is already used, and mitigation ids are unique among mitigations',
  'duplicate-assumption-id':
    'the assumption id "{id}" is already used, and assumption ids are unique among assumptions',
  'duplicate-threat-number':
    'the threat number {number} is already used, and threat numbers are unique across the model',
  'threat-number-above-issued':
    'the threat number {number} is above the last issued number {issued}',
  'flow-endpoint-self':
    'the flow names its own id "{id}", and a flow cannot anchor to itself',
  'flow-endpoint-foreign':
    'the element "{id}" is not in the flow’s own diagram',
  'flow-end-position-missing':
    'the element "{id}" is not on this diagram, and the end holds no position here',
  'flow-end-position-held':
    'the end attaches to "{id}", which this diagram places, so it cannot hold a position here',
  'unknown-element-reference': 'no element of the model has the id "{id}"',
  'unknown-threat-reference': 'no threat of the model has the id "{id}"',
  'related-element-unknown': '"{id}" names no other element of the model',
  'related-boundary-unknown': '"{id}" names no trust boundary of the model',
  'related-flow-unknown': '"{id}" names no flow of the model',
  'related-off-diagram':
    '"{id}" is on another diagram, and this file relates elements of one diagram only, a limit Saerskriven YAML version 3 lifts',
  'issue-flood': 'the file has more problems than a parse can list',
  'schema-threw': 'the parse stopped before it could report what is wrong',
});
