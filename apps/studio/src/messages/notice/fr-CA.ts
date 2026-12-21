import { catalogue } from '@saerskriven/i18n';
import { noticeMessages } from './contract.js';

export const noticeFrCA = catalogue(noticeMessages)('fr-CA')({
  problems: 'Problèmes',
  dismiss: 'Masquer le problème',
  'refusal-details': {
    one: '{count} détail du refus',
    many: '{count} de détails du refus',
    other: '{count} détails du refus',
  },
  'operation-refused': 'Le modèle a refusé la modification.',
  'file-unreachable': 'Saerskriven n’a pas pu accéder au fichier.',
  'recent-file-gone': 'Saerskriven n’a pas trouvé {name}.',
  'recent-file-dropped': 'Le fichier a été retiré de Fichiers récents.',
  'recovery-rejected':
    'Saerskriven a rejeté l’instantané de récupération enregistré.',
  'recovery-unavailable': 'La récupération locale n’est pas disponible.',
  'recovery-not-restored': 'Saerskriven n’a pas restauré la dernière session.',
  'no-format-claimed': 'Aucun format n’a reconnu {name}.',
  'formats-tried': 'Saerskriven a essayé {formats}.',
  'read-limit': '{name} dépasse une limite de lecture, alors rien ne l’a lu.',
  'read-limit-detail':
    '{limit} : la limite est de {bound}, le fichier a atteint {observed}.',
  'malformed-text':
    '{name} n’est pas un texte valide du format qui l’a reconnu.',
  'later-format-version':
    '{name} provient d’une version ultérieure de Saerskriven.',
  'later-format-version-detail':
    'Il est en Saerskriven YAML version {stated}, et cette version de Saerskriven lit les versions {first} à {last} du format. Ouvrez-le dans une version ultérieure.',
  'invalid-document':
    '{name} n’est pas un document valide du format qui l’a reconnu.',
  'invalid-model':
    '{name} est un document valide, mais le modèle qui en découle ne l’est pas.',
  'link-refused': 'Saerskriven n’a pas pu ouvrir le lien partagé.',
  'link-too-long':
    'Le lien compte {length} caractères, au-delà des {limit} qu’un lien peut contenir.',
  'link-past-read-bound':
    'Le modèle compte {size} octets en texte, au-delà des {bound} qu’une lecture accepte.',
  'link-not-a-link': 'L’adresse ne contient aucun lien partagé.',
  'link-encoding':
    'Le lien utilise l’encodage {prefix}, que cette version de Saerskriven ne lit pas. Une version ultérieure l’a écrit.',
  'link-cut-off':
    'Le lien est tronqué ou endommagé, alors il ne contient pas un modèle entier.',
  'link-module': 'Le module qui écrit et lit les liens ne s’est pas exécuté.',
  'link-too-large':
    'Le modèle que contient le lien dépasse une limite de lecture.',
  'link-not-a-model':
    'Le lien ne contient aucun modèle que Saerskriven peut lire.',
  'snapshot-limit-detail':
    '{limit} : la limite est de {bound}, l’instantané a atteint {observed}.',
  'snapshot-unsupported':
    'L’instantané enregistré est mal formé ou non pris en charge.',
  'snapshot-earlier-release':
    'Une version antérieure de Saerskriven a enregistré cette session sous une forme que cette version ne peut pas restaurer.',
  'snapshot-release':
    'Saerskriven {release} a enregistré cette session sous une forme que cette version ne peut pas restaurer.',
  'snapshot-restore-unfinished':
    'La session n’a pas pu être affichée. Le rechargement fait une nouvelle tentative.',
  'field-not-saved': 'Champ non enregistré : {field}.',
  'refused-character':
    'Le modèle n’accepte pas le caractère en position {position}.',
  'empty-name': 'Un nom ne peut pas être vide.',
  'op-element-properties': 'Les propriétés de l’élément ont été refusées.',
  'op-element-relationships':
    'L’élément a des relations de frontière invalides.',
  'op-fragment': 'Le graphe copié a été refusé.',
  'op-unknown-diagram': 'Le modèle ne contient aucun diagramme {id}.',
  'op-duplicate-diagram': 'Le modèle contient déjà un diagramme {id}.',
  'op-empty-title': 'Le diagramme {id} ne peut pas rester sans titre.',
  'op-title-character':
    'Le titre du diagramme {id} contient un caractère que le modèle n’accepte pas.',
  'op-diagram-not-empty': {
    one: 'Le diagramme {id} ne peut pas être supprimé tant qu’il contient des éléments, et il en contient {count}.',
    many: 'Le diagramme {id} ne peut pas être supprimé tant qu’il contient des éléments, et il en contient {count}.',
    other:
      'Le diagramme {id} ne peut pas être supprimé tant qu’il contient des éléments, et il en contient {count}.',
  },
  'op-unknown-element': 'Le modèle ne contient aucun élément {id}.',
  'op-not-on-diagram': 'Le diagramme {diagram} ne dessine pas l’élément {id}.',
  'op-already-on-diagram':
    'Le diagramme {diagram} dessine déjà l’élément {id}.',
  'op-last-placement':
    'Le diagramme {diagram} est le dernier à dessiner l’élément {id}. Supprimez-le plutôt du modèle.',
  'op-invalid-placement':
    'L’élément {id} ne peut pas être dessiné sur le diagramme {diagram} avec cette géométrie.',
  'op-several-diagrams':
    'L’élément {id} se trouve sur plus d’un diagramme : {diagrams}.',
  'op-merge-itself': 'L’élément {id} ne peut pas fusionner avec lui-même.',
  'op-merge-kinds':
    'Les éléments {id} et {into} sont de genres différents : {kind} et {intoKind}. Seuls des éléments du même genre fusionnent.',
  'op-merge-joined':
    'Le flux {flow} relie les éléments {id} et {into}, qui ne peuvent donc pas fusionner.',
  'op-merge-flow-ends':
    'Les flux {id} et {into} ne relient pas les mêmes éléments dans le même sens, et ne peuvent donc pas fusionner.',
  'op-source-not-away':
    'La source du flux {id} n’est pas tracée à l’écart de son élément sur le diagramme {diagram}.',
  'op-target-not-away':
    'La cible du flux {id} n’est pas tracée à l’écart de son élément sur le diagramme {diagram}.',
  'op-unknown-threat': 'Le modèle ne contient aucune menace {id}.',
  'op-unknown-mitigation': 'Le modèle ne contient aucune mesure {id}.',
  'op-unknown-assumption': 'Le modèle ne contient aucune hypothèse {id}.',
  'op-duplicate-element': 'Le modèle contient déjà un élément {id}.',
  'op-duplicate-threat': 'Le modèle contient déjà une menace {id}.',
  'op-duplicate-mitigation': 'Le modèle contient déjà une mesure {id}.',
  'op-duplicate-assumption': 'Le modèle contient déjà une hypothèse {id}.',
  'op-mitigation-without-threat':
    'La mesure {id} n’est liée à aucune menace, et une mesure s’ajoute sur une menace.',
  'op-assumption-without-threat':
    'L’hypothèse {id} n’est liée à aucune menace, et une hypothèse s’ajoute sur une menace.',
  'op-assumption-without-reference':
    'L’hypothèse {id} n’est liée à aucune menace ni à aucun élément, et ne s’applique pas au modèle.',
  'op-reused-number': 'Le numéro de menace {number} a déjà été attribué.',
  'op-changed-number':
    'La menace {id} ne peut pas prendre le numéro {number}, un numéro n’étant attribué qu’une fois.',
  'op-source-endpoint':
    'La source du flux désigne {id}, qui ne peut pas en être une.',
  'op-target-endpoint':
    'La destination du flux désigne {id}, qui ne peut pas en être une.',
  'op-not-resizable': 'L’élément {id} n’a pas de taille à définir.',
  'op-not-note': 'L’élément {id} n’est pas une note du canevas.',
  'op-not-flow': 'L’élément {id} n’est pas un flux.',
  'op-not-box-element':
    'Le diagramme {diagram} ne dessine pas l’élément {id} comme une boîte : seuls un acteur, un processus, un magasin de données, une note ou une frontière de confiance dessinée en rectangle peuvent être disposés.',
  'op-not-flow-anchor':
    'L’élément {id} ne peut pas recevoir d’extrémité de flux : seul un acteur, un processus ou un magasin de données le peut.',
  'op-not-trust-boundary':
    'L’élément {id} n’est pas une frontière de confiance.',
  'op-empty-name': 'L’élément {id} ne peut pas rester sans nom.',
  'op-element-character':
    'Le texte de l’élément {id} contient un caractère que le modèle n’accepte pas.',
  'op-model-title-character':
    'Le titre du modèle contient un caractère que le modèle n’accepte pas.',
  'op-model-owner-character':
    'Le responsable du modèle contient un caractère que le modèle n’accepte pas.',
  'op-model-description-character':
    'La description du modèle contient un caractère que le modèle n’accepte pas.',
  'op-contributor-character':
    'L’entrée {entry} des contributeurs contient un caractère que le modèle n’accepte pas.',
  'accent-not-kept':
    'Aucun accent donné : un fichier {format} ne garde pas ceci : {features}. Convertissez en modèle Saerskriven pour donner des accents.',
  'merge-not-kept':
    'Rien n’a été fusionné : un fichier {format} ne garde pas ceci : {features}. Convertissez en modèle Saerskriven pour les fusionner.',
  'paste-not-kept':
    'Rien n’a été collé : un fichier {format} ne garde pas ceci : {features}. Convertissez en modèle Saerskriven pour le coller.',
});
