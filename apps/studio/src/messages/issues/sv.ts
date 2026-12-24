import { catalogue } from '@saerskriven/i18n';
import { issueMessages } from './contract.js';

export const issuesSv = catalogue(issueMessages)('sv')({
  line: '{path}: {detail}',
  'line-record': '{path} (id {id}): {detail}',
  'line-root': 'hela dokumentet: {detail}',
  'kind-string': 'en text',
  'kind-number': 'ett tal',
  'kind-integer': 'ett heltal',
  'kind-boolean': 'ett sant eller falskt värde',
  'kind-array': 'en lista',
  'kind-object': 'ett objekt',
  'kind-date': 'ett datum',
  'kind-null': 'nullvärdet',
  'kind-undefined': 'ett värde som saknas',
  'kind-other': 'ett värde av annat slag',
  'format-regex': 'texten följer inte mönstret som schemat deklarerar',
  'format-url': 'texten är inte en webbadress',
  'format-date': 'texten är inte ett ISO-datum',
  'format-datetime': 'texten är inte ett ISO-datum med tid',
  'format-other': 'texten följer inte formatet som schemat deklarerar',
  'type-mismatch': 'ska vara {expected} men är {received}',
  'value-unexpected': 'ett värde bland {values} väntades',
  'option-unmatched': 'inget deklarerat alternativ tar emot detta värde',
  'too-small-characters': {
    one: 'minst {bound} tecken väntades',
    other: 'minst {bound} tecken väntades',
  },
  'too-small-items': {
    one: 'minst {bound} värde väntades',
    other: 'minst {bound} värden väntades',
  },
  'too-small-value': 'ett värde på minst {bound} väntades',
  'too-small-above': 'ett värde över {bound} väntades',
  'too-big-characters': {
    one: 'högst {bound} tecken väntades',
    other: 'högst {bound} tecken väntades',
  },
  'too-big-items': {
    one: 'högst {bound} värde väntades',
    other: 'högst {bound} värden väntades',
  },
  'too-big-value': 'ett värde på högst {bound} väntades',
  'too-big-below': 'ett värde under {bound} väntades',
  'value-refused': 'värdet tas inte emot här',
  'operation-unknown': 'ingen operation i den här servern utför den',
  'text-character-refused': 'texten bär ett tecken som modellen avvisar',
  'link-label-refused': 'en länks etikett måste vara en rad med text',
  'link-url-refused':
    'en länks adress måste vara en http- eller https-adress utan användarnamn och lösenord',
  'tag-refused':
    'en tagg måste vara en rad på högst 64 tecken med text, utan mellanslag först eller sist',
  'tag-repeated': 'ett element eller ett hot bär varje tagg en gång',
  'element-kind-changed': 'egenskaperna måste stämma med elementets slag',
  'duplicate-element-id':
    'element-id:t ”{id}” är redan taget, och element-id är unika i hela modellen',
  'duplicate-diagram-id':
    'diagram-id:t ”{id}” är redan taget, och diagram-id är unika i hela modellen',
  'placement-element-unknown':
    'diagrammet placerar ”{id}”, som inte namnger något element i modellen',
  'duplicate-placement':
    'elementet ”{id}” placeras en andra gång i samma diagram, och ett element ritas högst en gång i varje diagram',
  'placement-geometry-mismatch':
    'placeringen av ”{id}” bär inte den geometri som dess slag tar',
  'element-unplaced': 'elementet ”{id}” är inte placerat i något diagram',
  'duplicate-threat-id':
    'hot-id:t ”{id}” är redan taget, och hot-id är unika bland hoten',
  'duplicate-mitigation-id':
    'åtgärds-id:t ”{id}” är redan taget, och åtgärds-id är unika bland åtgärderna',
  'duplicate-assumption-id':
    'antagande-id:t ”{id}” är redan taget, och antagande-id är unika bland antagandena',
  'duplicate-threat-number':
    'hotnumret {number} är redan taget, och hotnummer är unika i hela modellen',
  'threat-number-above-issued':
    'hotnumret {number} ligger över det senast utdelade numret {issued}',
  'flow-endpoint-self':
    'flödet namnger sitt eget id ”{id}”, och ett flöde kan inte fästa vid sig självt',
  'flow-endpoint-foreign': 'elementet ”{id}” finns inte i flödets eget diagram',
  'flow-end-position-missing':
    'elementet ”{id}” finns inte i det här diagrammet, och änden saknar position här',
  'flow-end-position-held':
    'änden är fäst vid ”{id}”, som det här diagrammet placerar, och kan därför inte ha någon position här',
  'unknown-element-reference': 'inget element i modellen bär id:t ”{id}”',
  'unknown-threat-reference': 'inget hot i modellen bär id:t ”{id}”',
  'related-element-unknown': '”{id}” namnger inget annat element i modellen',
  'related-boundary-unknown': '”{id}” namnger ingen förtroendegräns i modellen',
  'related-flow-unknown': '”{id}” namnger inget flöde i modellen',
  'related-off-diagram':
    '”{id}” finns i ett annat diagram, och den här filen kopplar bara samman element i ett och samma diagram, en gräns som Saerskriven YAML version 3 tar bort',
  'issue-flood': 'filen bär fler problem än en tolkning kan räkna upp',
  'schema-threw': 'tolkningen stannade innan den kunde säga vad som är fel',
});
