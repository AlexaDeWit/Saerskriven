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
  'counted-kind': '{kind} : {count}',
  'kept-kind': '{line}. Réenregistrer ce fichier n’en perd rien.',
  'kind-assumption-unrecorded': 'Hypothèses',
  'kind-note-name-dropped': 'Noms de textes, une fois par diagramme',
  'kind-scope-marking-dropped':
    'Marquages hors périmètre, une fois par diagramme',
  'kind-links-dropped': 'Enregistrements qui perdent leurs liens',
  'kind-tags-dropped': 'Enregistrements qui perdent leurs étiquettes',
  'kind-accents-dropped': 'Accentuations',
  'kind-accent-unknown': 'Accentuations d’éléments inconnues',
  'kind-assumption-element-links-unknown':
    'Hypothèses liées à des éléments absents du fichier',
  'kind-size-raised': 'Tailles augmentées au minimum du format',
  'kind-threat-attachment-stray':
    'Rattachements de menaces sans place dans le format',
  'kind-threat-unplaceable': 'Menaces entières',
  'kind-threat-model-link-dropped': 'Rattachements de menaces au modèle entier',
  'kind-threat-split-across-elements':
    'Menaces copiées sous plusieurs éléments',
  'kind-element-split-across-diagrams':
    'Éléments copiés sur chacun de leurs diagrammes',
  'kind-flow-end-drawn-away-freed':
    'Extrémités de flux devenues libres, une fois par diagramme',
  'kind-relationships-off-diagram-dropped':
    'Éléments qui perdent leurs liens vers d’autres diagrammes, une fois par diagramme',
  'kind-threat-category-unnamed':
    'Menaces dont la catégorie est personnalisée à la réouverture',
  'kind-mitigation-records-merged':
    'Menaces dont les mesures deviennent une seule sans titre',
  'kind-mitigation-title-merged':
    'Menaces dont le titre de la mesure est désormais dans le texte',
  'kind-mitigation-empty-dropped': 'Mesures vides, une fois par menace',
  'kind-mitigation-status-dropped':
    'États de mesures différents à la réouverture, une fois par menace',
  'kind-mitigation-unlinked': 'Mesures entières',
  'kind-mitigation-split-across-threats':
    'Mesures copiées sur plusieurs menaces',
  'kind-threat-status-unmapped': 'Menaces dont l’état est inconnu',
  'kind-threat-severity-unmapped': 'Menaces dont la gravité est inconnue',
  'kind-threat-category-eop-suit':
    'Menaces avec une carte Elevation of Privilege',
  'kind-threat-category-unmapped':
    'Menaces dont la catégorie est lue comme personnalisée',
  'kind-key-undeclared': 'Clés non lues',
  'kind-otm-threat-split': 'Copies de menaces pour d’autres occurrences',
  'kind-otm-threat-status-unmapped':
    'États de menaces lus comme ouverts et gardés dans les descriptions',
  'kind-otm-mitigation-split': 'Copies de mesures pour d’autres occurrences',
  'kind-otm-mitigation-status-retained':
    'États de mesures lus comme proposés et gardés dans les descriptions',
  'kind-otm-mitigation-unlinked':
    'Mesures sans menace, désormais des lignes de la description du modèle',
  'kind-otm-assets-as-descriptions': 'Actifs, désormais des descriptions',
  'kind-otm-components-as-processes':
    'Types de composants, désormais des processus',
  'kind-tmbom-control-proposed':
    'États de contrôles lus comme proposés et gardés dans les descriptions',
  'kind-tmbom-control-unlinked':
    'Contrôles sans menace, désormais des lignes de la description du modèle',
  'kind-tmbom-flow-fields-as-prose':
    'Chiffrement et sensibilité des flux, désormais du texte de description',
  'kind-tmbom-data-set-as-prose':
    'Jeux de données, désormais du texte sur leurs magasins de données',
  'kind-tmbom-data-set-dropped':
    'Jeux de données sur aucun magasin de données, non lus',
  'kind-field-not-retained': 'Champs non lus',
});
