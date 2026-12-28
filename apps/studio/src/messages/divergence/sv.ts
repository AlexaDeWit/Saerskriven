import { catalogue } from '@saerskriven/i18n';
import { divergenceMessages } from './contract.js';

export const divergenceSv = catalogue(divergenceMessages)('sv')({
  line: '{subject}: {detail}',
  repeated: { one: '{line}', other: '{line}, {count} gånger' },
  kept: '{line}. Behålls om filen sparas igen.',
  threat: 'hot {number} ”{title}”',
  'threat-untitled': 'hot {number}',
  'subject-threat': 'Hot {number} ”{title}”',
  'subject-threat-untitled': 'Hot {number}',
  'subject-actor': 'Aktör',
  'subject-actor-named': 'Aktör ”{name}”',
  'subject-process': 'Process',
  'subject-process-named': 'Process ”{name}”',
  'subject-store': 'Datalager',
  'subject-store-named': 'Datalager ”{name}”',
  'subject-flow': 'Flöde',
  'subject-flow-named': 'Flöde ”{name}”',
  'subject-text': 'Notering',
  'subject-text-named': 'Notering ”{name}”',
  'subject-trust-boundary': 'Förtroendegräns',
  'subject-trust-boundary-named': 'Förtroendegräns ”{name}”',
  'subject-mitigation': 'Åtgärd ”{title}”',
  'subject-mitigation-titled-on': 'Åtgärd ”{title}” för {threat}',
  'subject-mitigation-on': 'Åtgärd för {threat}',
  'subject-mitigation-untitled': 'Åtgärd',
  'subject-assumption-on': 'Antagande för {threat}',
  'subject-assumption-on-model': 'Antagande för modellen',
  'subject-assumption': 'Antagande',
  'whole-threat': 'hela hotet',
  'whole-mitigation': 'hela åtgärden',
  'whole-assumption': 'hela antagandet',
  'split-into-copies': {
    one: 'en enda post, nu {count} kopia',
    other: 'en enda post, nu {count} kopior',
  },
  'element-split-across-diagrams':
    'ett enda element, nu en kopia i vart och ett av {diagrams}',
  'flow-end-drawn-away-freed':
    'dess ände vid {name} i {diagram}, nu en fri ände',
  'relationships-off-diagram-dropped': {
    one: 'dess koppling i {diagram} till {count} element i ett annat diagram',
    other: 'dess kopplingar i {diagram} till {count} element i andra diagram',
  },
  'note-name-dropped': 'dess namn',
  'scope-marking-dropped': 'dess markering utanför omfattningen',
  'links-dropped': { one: 'dess länk', other: 'dess {count} länkar' },
  'tags-dropped': { one: 'dess tagg', other: 'dess {count} taggar' },
  'accents-dropped': {
    one: 'Accenten på {count} objekt',
    other: 'Accenterna på {count} objekt',
  },
  'accent-unknown': 'dess accent ”{accent}”',
  'assumption-element-links-unknown': {
    one: 'dess länk till {elements}, som inte pekar ut något element i filen',
    other:
      'dess länkar till {elements}, som inte pekar ut något element i filen',
  },
  'size-raised':
    'dess storlek {width} × {height}, nu {writtenWidth} × {writtenHeight}',
  'threat-attachment-stray-text': 'dess koppling till noteringen',
  'threat-attachment-stray-text-named':
    'dess koppling till noteringen ”{name}”',
  'threat-attachment-stray-trust-boundary':
    'dess koppling till förtroendegränsen',
  'threat-attachment-stray-trust-boundary-named':
    'dess koppling till förtroendegränsen ”{name}”',
  'threat-attachment-stray-unknown':
    'dess koppling till ett element som saknas',
  'threat-model-link-dropped': 'dess koppling till hela modellen',
  'threat-category-unnamed':
    'dess kategori, en egen kategori när filen öppnas igen',
  'mitigation-records-merged': {
    one: 'dess {count} åtgärd, nu en enda utan titel',
    other: 'dess {count} åtgärder, nu en enda utan titel',
  },
  'mitigation-title-merged': 'åtgärdens titel, nu en del av texten',
  'mitigation-status-dropped': '{status}, {inferred} när filen öppnas igen',
  'threat-status-unmapped': 'dess status ”{status}”',
  'threat-severity-unmapped': 'dess allvarlighetsgrad ”{severity}”',
  'threat-category-eop-suit': 'dess kort i Elevation of Privilege',
  'threat-category-unmapped':
    'dess kategori ”{category}”, läst som en egen kategori',
  'key-undeclared': 'Nyckel {path}: inte läst',
  'otm-threat-split': 'kopierat för en annan förekomst',
  'otm-threat-status-unmapped':
    'dess status ”{status}”, läst som öppen och kvar i dess beskrivning',
  'otm-mitigation-split': 'kopierad för en annan förekomst',
  'otm-mitigation-status-retained':
    'dess status ”{status}”, läst som föreslagen och kvar i dess beskrivning',
  'otm-mitigation-unlinked':
    'Åtgärd ”{id}”: utan hot, nu en rad i modellens beskrivning',
  'otm-assets-as-descriptions':
    'Tillgångar: nu beskrivningar på flöden och komponenter, inte längre delade',
  'otm-components-as-processes':
    'Komponenttyper: nu processer, kvar i beskrivningarna',
  'tmbom-control-proposed':
    'dess status, läst som föreslagen och kvar i dess beskrivning',
  'tmbom-control-unlinked':
    'Kontroll ”{name}”: utan hot, nu en rad i modellens beskrivning',
  'tmbom-flow-fields-as-prose':
    'Flödenas kryptering och känslighet: nu beskrivningstext',
  'tmbom-data-set-as-prose':
    'Datamängd ”{name}”: nu text på dess datalager, inte längre delad',
  'tmbom-data-set-dropped': 'Datamängd ”{name}”: på inget datalager, inte läst',
  'field-not-retained': 'Fält {path}: inte läst',
  'counted-kind': '{kind}: {count}',
  'kept-kind': '{line}. Behålls om filen sparas igen.',
  'kind-assumption-unrecorded': 'Antaganden',
  'kind-note-name-dropped': 'Namn på texter, en gång per diagram',
  'kind-scope-marking-dropped':
    'Markeringar utanför omfattningen, en gång per diagram',
  'kind-links-dropped': 'Poster vars länkar går förlorade',
  'kind-tags-dropped': 'Poster vars taggar går förlorade',
  'kind-accents-dropped': 'Accenter',
  'kind-accent-unknown': 'Okända accenter på element',
  'kind-assumption-element-links-unknown':
    'Antaganden med länkar till element som saknas i filen',
  'kind-size-raised': 'Storlekar höjda till formatets minsta',
  'kind-threat-attachment-stray': 'Hotkopplingar som formatet saknar plats för',
  'kind-threat-unplaceable': 'Hela hot',
  'kind-threat-model-link-dropped': 'Hotkopplingar till hela modellen',
  'kind-threat-split-across-elements': 'Hot kopierade under flera element',
  'kind-element-split-across-diagrams':
    'Element kopierade till vart och ett av sina diagram',
  'kind-flow-end-drawn-away-freed':
    'Flödesändar som blir fria ändar, en gång per diagram',
  'kind-relationships-off-diagram-dropped':
    'Element vars kopplingar till andra diagram går förlorade, en gång per diagram',
  'kind-threat-category-unnamed':
    'Hot vars kategori blir en egen kategori när filen öppnas igen',
  'kind-mitigation-records-merged': 'Hot vars åtgärder blir en enda utan titel',
  'kind-mitigation-title-merged':
    'Hot vars åtgärdstitel nu är en del av texten',
  'kind-mitigation-empty-dropped': 'Tomma åtgärder, en gång per hot',
  'kind-mitigation-status-dropped':
    'Åtgärdsstatusar som blir andra när filen öppnas igen, en gång per hot',
  'kind-mitigation-unlinked': 'Hela åtgärder',
  'kind-mitigation-split-across-threats': 'Åtgärder kopierade till flera hot',
  'kind-threat-status-unmapped': 'Hot med okänd status',
  'kind-threat-severity-unmapped': 'Hot med okänd allvarlighetsgrad',
  'kind-threat-category-eop-suit': 'Hot med ett kort i Elevation of Privilege',
  'kind-threat-category-unmapped':
    'Hot vars kategori lästs som en egen kategori',
  'kind-key-undeclared': 'Nycklar som inte lästs',
  'kind-otm-threat-split': 'Kopior av hot för andra förekomster',
  'kind-otm-threat-status-unmapped':
    'Hotstatusar lästa som öppna och kvar i beskrivningarna',
  'kind-otm-mitigation-split': 'Kopior av åtgärder för andra förekomster',
  'kind-otm-mitigation-status-retained':
    'Åtgärdsstatusar lästa som föreslagna och kvar i beskrivningarna',
  'kind-otm-mitigation-unlinked':
    'Åtgärder utan hot, nu rader i modellens beskrivning',
  'kind-otm-assets-as-descriptions': 'Tillgångar, nu beskrivningar',
  'kind-otm-components-as-processes': 'Komponenttyper, nu processer',
  'kind-tmbom-control-proposed':
    'Kontrollstatusar lästa som föreslagna och kvar i beskrivningarna',
  'kind-tmbom-control-unlinked':
    'Kontroller utan hot, nu rader i modellens beskrivning',
  'kind-tmbom-flow-fields-as-prose':
    'Flödenas kryptering och känslighet, nu beskrivningstext',
  'kind-tmbom-data-set-as-prose': 'Datamängder, nu text på sina datalager',
  'kind-tmbom-data-set-dropped': 'Datamängder på inget datalager, inte lästa',
  'kind-field-not-retained': 'Fält som inte lästs',
});
