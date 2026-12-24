import { catalogue } from '@saerskriven/i18n';
import { issueMessages } from './contract.js';

export const issuesFrCA = catalogue(issueMessages)('fr-CA')({
  line: '{path} : {detail}',
  'line-record': '{path} (id {id}) : {detail}',
  'line-root': 'le document entier : {detail}',
  'kind-string': 'un texte',
  'kind-number': 'un nombre',
  'kind-integer': 'un nombre entier',
  'kind-boolean': 'une valeur vraie ou fausse',
  'kind-array': 'une liste',
  'kind-object': 'un objet',
  'kind-date': 'une date',
  'kind-null': 'la valeur nulle',
  'kind-undefined': 'une valeur absente',
  'kind-other': 'une valeur d’un autre genre',
  'format-regex': 'le texte ne correspond pas au motif déclaré par le schéma',
  'format-url': 'le texte n’est pas une adresse web',
  'format-date': 'le texte n’est pas une date ISO',
  'format-datetime': 'le texte n’est pas une date et une heure ISO',
  'format-other': 'le texte ne correspond pas au format déclaré par le schéma',
  'type-mismatch': 'devait être {expected} mais est {received}',
  'value-unexpected': 'une valeur parmi {values} était attendue',
  'option-unmatched': 'aucune option déclarée n’accepte cette valeur',
  'too-small-characters': {
    one: 'au moins {bound} caractère était attendu',
    many: 'au moins {bound} de caractères étaient attendus',
    other: 'au moins {bound} caractères étaient attendus',
  },
  'too-small-items': {
    one: 'au moins {bound} entrée était attendue',
    many: 'au moins {bound} d’entrées étaient attendues',
    other: 'au moins {bound} entrées étaient attendues',
  },
  'too-small-value': 'une valeur d’au moins {bound} était attendue',
  'too-small-above': 'une valeur supérieure à {bound} était attendue',
  'too-big-characters': {
    one: 'au plus {bound} caractère était attendu',
    many: 'au plus {bound} de caractères étaient attendus',
    other: 'au plus {bound} caractères étaient attendus',
  },
  'too-big-items': {
    one: 'au plus {bound} entrée était attendue',
    many: 'au plus {bound} d’entrées étaient attendues',
    other: 'au plus {bound} entrées étaient attendues',
  },
  'too-big-value': 'une valeur d’au plus {bound} était attendue',
  'too-big-below': 'une valeur inférieure à {bound} était attendue',
  'value-refused': 'la valeur n’est pas acceptée ici',
  'operation-unknown': 'aucune opération de ce serveur ne l’applique',
  'text-character-refused': 'le texte porte un caractère que le modèle refuse',
  'link-label-refused':
    'le libellé d’un lien doit tenir sur une ligne et contenir du texte',
  'link-url-refused':
    'l’adresse d’un lien doit être une adresse http ou https sans nom d’utilisateur ni mot de passe',
  'tag-refused':
    'une étiquette doit tenir sur une ligne d’au plus 64 caractères, contenir du texte et ne commencer ni finir par une espace',
  'tag-repeated':
    'un élément ou une menace porte chaque étiquette une seule fois',
  'element-kind-changed':
    'les propriétés doivent correspondre au genre de l’élément',
  'duplicate-element-id':
    'l’identifiant d’élément « {id} » est déjà pris, et les identifiants d’élément sont uniques dans tout le modèle',
  'duplicate-diagram-id':
    'l’identifiant de diagramme « {id} » est déjà pris, et les identifiants de diagramme sont uniques dans tout le modèle',
  'placement-element-unknown':
    'le diagramme place « {id} », qui ne nomme aucun élément du modèle',
  'duplicate-placement':
    'l’élément « {id} » est placé une deuxième fois sur un même diagramme, et un élément se dessine au plus une fois sur chaque diagramme',
  'placement-geometry-mismatch':
    'le placement de « {id} » ne porte pas la géométrie que prend son genre',
  'element-unplaced': 'l’élément « {id} » n’est placé sur aucun diagramme',
  'duplicate-threat-id':
    'l’identifiant de menace « {id} » est déjà pris, et les identifiants de menace sont uniques parmi les menaces',
  'duplicate-mitigation-id':
    'l’identifiant de mesure « {id} » est déjà pris, et les identifiants de mesure sont uniques parmi les mesures',
  'duplicate-assumption-id':
    'l’identifiant d’hypothèse « {id} » est déjà pris, et les identifiants d’hypothèse sont uniques parmi les hypothèses',
  'duplicate-threat-number':
    'le numéro de menace {number} est déjà pris, et les numéros de menace sont uniques dans tout le modèle',
  'threat-number-above-issued':
    'le numéro de menace {number} dépasse le dernier numéro attribué {issued}',
  'flow-endpoint-self':
    'le flux nomme son propre identifiant « {id} », et un flux ne peut pas s’ancrer à lui-même',
  'flow-endpoint-foreign':
    'l’élément « {id} » ne se trouve pas dans le diagramme du flux',
  'flow-end-position-missing':
    'l’élément « {id} » ne se trouve pas sur ce diagramme, et l’extrémité n’y a pas de position',
  'flow-end-position-held':
    'l’extrémité est rattachée à « {id} », que ce diagramme place, et ne peut donc pas y avoir de position',
  'unknown-element-reference':
    'aucun élément du modèle ne porte l’identifiant « {id} »',
  'unknown-threat-reference':
    'aucune menace du modèle ne porte l’identifiant « {id} »',
  'related-element-unknown': '« {id} » ne nomme aucun autre élément du modèle',
  'related-boundary-unknown':
    '« {id} » ne nomme aucune frontière de confiance du modèle',
  'related-flow-unknown': '« {id} » ne nomme aucun flux du modèle',
  'related-off-diagram':
    '« {id} » se trouve sur un autre diagramme, et ce fichier ne relie que les éléments d’un même diagramme, une limite que Saerskriven YAML version 3 lève',
  'issue-flood':
    'le fichier porte plus de problèmes qu’une analyse ne peut en énumérer',
  'schema-threw':
    'l’analyse s’est arrêtée avant de pouvoir dire ce qui ne va pas',
});
