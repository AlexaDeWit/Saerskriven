import { catalogue } from '@saerskriven/i18n';
import { divergenceMessages } from './contract.js';

export const divergenceFrCA = catalogue(divergenceMessages)('fr-CA')({
  line: '{subject} : {detail}',
  repeated: {
    one: '{line}',
    many: '{line}, {count} de fois',
    other: '{line}, {count} fois',
  },
  kept: '{line}. Réenregistrer ce fichier n’en perd rien.',
  threat: 'la menace {number} « {title} »',
  'threat-untitled': 'la menace {number}',
  'subject-threat': 'Menace {number} « {title} »',
  'subject-threat-untitled': 'Menace {number}',
  'subject-actor': 'Acteur',
  'subject-actor-named': 'Acteur « {name} »',
  'subject-process': 'Processus',
  'subject-process-named': 'Processus « {name} »',
  'subject-store': 'Magasin de données',
  'subject-store-named': 'Magasin de données « {name} »',
  'subject-flow': 'Flux',
  'subject-flow-named': 'Flux « {name} »',
  'subject-text': 'Texte',
  'subject-text-named': 'Texte « {name} »',
  'subject-trust-boundary': 'Frontière de confiance',
  'subject-trust-boundary-named': 'Frontière de confiance « {name} »',
  'subject-mitigation': 'Mesure « {title} »',
  'subject-mitigation-titled-on': 'Mesure « {title} » de {threat}',
  'subject-mitigation-on': 'Mesure de {threat}',
  'subject-mitigation-untitled': 'Mesure',
  'subject-assumption-on': 'Hypothèse de {threat}',
  'subject-assumption-on-model': 'Hypothèse du modèle',
  'subject-assumption': 'Hypothèse',
  'whole-threat': 'la menace entière',
  'whole-mitigation': 'la mesure entière',
  'whole-assumption': 'l’hypothèse entière',
  'split-into-copies': {
    one: 'un seul enregistrement, désormais {count} copie',
    many: 'un seul enregistrement, désormais {count} de copies',
    other: 'un seul enregistrement, désormais {count} copies',
  },
  'element-split-across-diagrams':
    'un seul élément, désormais une copie sur chacun de ces diagrammes : {diagrams}',
  'flow-end-drawn-away-freed':
    'son extrémité sur {name} dans {diagram}, désormais une extrémité libre',
  'relationships-off-diagram-dropped': {
    one: 'son lien sur {diagram} vers {count} élément d’un autre diagramme',
    many: 'ses liens sur {diagram} vers {count} d’éléments d’autres diagrammes',
    other: 'ses liens sur {diagram} vers {count} éléments d’autres diagrammes',
  },
  'note-name-dropped': 'son nom',
  'scope-marking-dropped': 'son marquage hors périmètre',
  'links-dropped': {
    one: 'son lien',
    many: 'ses {count} de liens',
    other: 'ses {count} liens',
  },
  'tags-dropped': {
    one: 'son étiquette',
    many: 'ses {count} d’étiquettes',
    other: 'ses {count} étiquettes',
  },
  'accents-dropped': {
    one: 'L’accentuation de {count} élément',
    many: 'Les accentuations de {count} d’éléments',
    other: 'Les accentuations de {count} éléments',
  },
  'accent-unknown': 'son accentuation « {accent} »',
  'assumption-element-links-unknown': {
    one: 'son lien vers {elements}, qui ne désigne aucun élément du fichier',
    many: 'ses liens vers {elements}, qui ne désignent aucun élément du fichier',
    other:
      'ses liens vers {elements}, qui ne désignent aucun élément du fichier',
  },
  'size-raised':
    'sa taille de {width} × {height}, désormais {writtenWidth} × {writtenHeight}',
  'threat-attachment-stray-text': 'son rattachement au texte',
  'threat-attachment-stray-text-named': 'son rattachement au texte « {name} »',
  'threat-attachment-stray-trust-boundary':
    'son rattachement à la frontière de confiance',
  'threat-attachment-stray-trust-boundary-named':
    'son rattachement à la frontière de confiance « {name} »',
  'threat-attachment-stray-unknown': 'son rattachement à un élément absent',
  'threat-model-link-dropped': 'son rattachement au modèle entier',
  'threat-category-unnamed': 'sa catégorie, personnalisée à la réouverture',
  'mitigation-records-merged': {
    one: 'sa {count} mesure, désormais une seule sans titre',
    many: 'ses {count} de mesures, désormais une seule sans titre',
    other: 'ses {count} mesures, désormais une seule sans titre',
  },
  'mitigation-title-merged': 'le titre de sa mesure, désormais dans le texte',
  'mitigation-status-dropped': '{status}, {inferred} à la réouverture',
  'threat-status-unmapped': 'son état « {status} »',
  'threat-severity-unmapped': 'sa gravité « {severity} »',
  'threat-category-eop-suit': 'sa carte Elevation of Privilege',
  'threat-category-unmapped':
    'sa catégorie « {category} », lue comme une catégorie personnalisée',
  'key-undeclared': 'Clé {path} : non lue',
  'otm-threat-split': 'copiée pour une autre occurrence',
  'otm-threat-status-unmapped':
    'son état « {status} », lu comme ouvert et gardé dans sa description',
  'otm-mitigation-split': 'copiée pour une autre occurrence',
  'otm-mitigation-status-retained':
    'son état « {status} », lu comme proposé et gardé dans sa description',
  'otm-mitigation-unlinked':
    'Mesure « {id} » : sans menace, désormais une ligne de la description du modèle',
  'otm-assets-as-descriptions':
    'Actifs : désormais des descriptions sur les flux et les composants, non partagés',
  'otm-components-as-processes':
    'Types de composants : désormais des processus, gardés dans les descriptions',
  'tmbom-control-proposed':
    'son état, lu comme proposé et gardé dans sa description',
  'tmbom-control-unlinked':
    'Contrôle « {name} » : sans menace, désormais une ligne de la description du modèle',
  'tmbom-flow-fields-as-prose':
    'Chiffrement et sensibilité des flux : désormais du texte de description',
  'tmbom-data-set-as-prose':
    'Jeu de données « {name} » : désormais du texte sur ses magasins de données, non partagé',
  'tmbom-data-set-dropped':
    'Jeu de données « {name} » : sur aucun magasin de données, non lu',
  'field-not-retained': 'Champ {path} : non lu',
});
