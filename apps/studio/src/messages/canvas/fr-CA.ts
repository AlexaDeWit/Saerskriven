import { catalogue } from '@saerskriven/i18n';
import { canvasMessages } from './contract.js';

export const canvasFrCA = catalogue(canvasMessages)('fr-CA')({
  quoted: '« {text} »',
  'snap-on': 'Alignement sur la grille activé.',
  'snap-off': 'Alignement sur la grille désactivé.',
  'diagram-shown': 'Affichage de « {title} ».',
  'diagram-added': '« {title} » ajouté.',
  'diagram-renamed': 'Diagramme renommé en « {title} ».',
  'diagram-moved': '« {title} » déplacé, maintenant {place} sur {count}.',
  'diagram-removed': 'Diagramme « {title} » supprimé.',
  'selection-cleared': 'Sélection effacée.',
  'geometry-updated': 'Position et taille mises à jour.',
  'geometry-invalid':
    'Saisissez des coordonnées de {low} à {high} et des dimensions de {least} à {high}.',
  arranged: {
    one: '{count} nœud disposé. Les coudes des flux et les extrémités libres restent en place.',
    many: '{count} de nœuds disposés. Les coudes des flux et les extrémités libres restent en place.',
    other:
      '{count} nœuds disposés. Les coudes des flux et les extrémités libres restent en place.',
  },
  'source-changed': 'Source du flux modifiée.',
  'target-changed': 'Destination du flux modifiée.',
  'flow-both-ways': 'Sens modifié : {flow} circule dans les deux sens.',
  'flow-one-way': 'Sens modifié : {flow} circule dans un seul sens.',
  'flow-reversed': 'Sens inversé : {flow}.',
  'boundary-curved': 'Forme modifiée : {boundary} est maintenant une courbe.',
  'boundary-boxed': 'Forme modifiée : {boundary} est maintenant un rectangle.',
  'point-added': 'Point {number} ajouté sur {boundary}.',
  'point-moved': 'Point {number} déplacé sur {boundary}.',
  'point-removed': 'Point {number} retiré : {boundary}.',
  'point-kept':
    'Une courbe de frontière de confiance garde au moins deux points.',
  'removed-named': 'Supprimé : {name}.',
  'removed-elements': {
    one: '{count} élément supprimé.',
    many: '{count} d’éléments supprimés.',
    other: '{count} éléments supprimés.',
  },
  'unplaced-named': 'Retiré du diagramme {diagram} : {name}.',
  'unplaced-elements': {
    one: '{count} élément retiré du diagramme {diagram}.',
    many: '{count} d’éléments retirés du diagramme {diagram}.',
    other: '{count} éléments retirés du diagramme {diagram}.',
  },
  'still-on': 'Toujours sur {diagrams}.',
  'added-existing': {
    one: '{count} élément ajouté au diagramme {diagram}.',
    many: '{count} d’éléments ajoutés au diagramme {diagram}.',
    other: '{count} éléments ajoutés au diagramme {diagram}.',
  },
  'flows-added': {
    one: '{count} flux ajouté.',
    many: '{count} de flux ajoutés.',
    other: '{count} flux ajoutés.',
  },
  'nothing-to-add': 'Tous les éléments sont déjà sur {diagram}.',
  merged: 'Élément fusionné dans {into} : {element}.',
  'merge-dropped': 'Son placement sur {diagrams} a été retiré.',
  'flows-detached': {
    one: '{count} flux détaché.',
    many: '{count} de flux détachés.',
    other: '{count} flux détachés.',
  },
  'threat-links-dropped': {
    one: '{count} lien de menace retiré.',
    many: '{count} de liens de menace retirés.',
    other: '{count} liens de menace retirés.',
  },
  'threats-removed': {
    one: '{count} menace supprimée.',
    many: '{count} de menaces supprimées.',
    other: '{count} menaces supprimées.',
  },
  'assumptions-removed': {
    one: '{count} hypothèse supprimée.',
    many: '{count} d’hypothèses supprimées.',
    other: '{count} hypothèses supprimées.',
  },
  'bend-added': 'Coude {number} ajouté sur {flow}.',
  'bend-moved': 'Coude {number} déplacé sur {flow}.',
  'bend-removed': 'Coude {number} retiré : {flow}.',
  'bend-at': 'Coude en x {x}, y {y}.',
  'source-released': 'Source libérée pour suivre le tracé : {flow}.',
  'target-released': 'Destination libérée pour suivre le tracé : {flow}.',
  'source-pinned': 'Source fixée : {flow}. Côté : {side}.',
  'target-pinned': 'Destination fixée : {flow}. Côté : {side}.',
  'source-freed': 'Source détachée : {flow}.',
  'target-freed': 'Destination détachée : {flow}.',
  'source-moved': 'Source déplacée : {flow}.',
  'target-moved': 'Destination déplacée : {flow}.',
  'free-end-kept': 'Une extrémité de flux libre reste où elle est.',
  'size-kept': 'Un contrôle de redimensionnement ne réduit pas davantage.',
  'position-invalid': 'Entrez des coordonnées de {low} à {high}.',
  'undo-done': 'Annulation effectuée.',
  'redo-done': 'Rétablissement effectué.',
  'undo-done-on': 'Annulé sur {diagrams}.',
  'redo-done-on': 'Rétabli sur {diagrams}.',
  'threat-deleted': 'Menace {number} supprimée.',
  'threat-opened-in-model-panel':
    'Menace {number} ouverte dans le volet du modèle.',
  'threat-attached-to-actor': 'Menace {number} rattachée à l’acteur.',
  'threat-attached-to-actor-named':
    'Menace {number} rattachée à l’acteur « {name} ».',
  'threat-attached-to-process': 'Menace {number} rattachée au processus.',
  'threat-attached-to-process-named':
    'Menace {number} rattachée au processus « {name} ».',
  'threat-attached-to-store':
    'Menace {number} rattachée au magasin de données.',
  'threat-attached-to-store-named':
    'Menace {number} rattachée au magasin de données « {name} ».',
  'threat-attached-to-text': 'Menace {number} rattachée à la note.',
  'threat-attached-to-text-named':
    'Menace {number} rattachée à la note « {name} ».',
  'threat-attached-to-flow': 'Menace {number} rattachée au flux {ends}.',
  'threat-attached-to-flow-named':
    'Menace {number} rattachée au flux « {name} ».',
  'threat-attached-to-trust-boundary':
    'Menace {number} rattachée à la frontière de confiance.',
  'threat-attached-to-trust-boundary-named':
    'Menace {number} rattachée à la frontière de confiance « {name} ».',
  'threat-detached-from-actor': 'Menace {number} détachée de l’acteur.',
  'threat-detached-from-actor-named':
    'Menace {number} détachée de l’acteur « {name} ».',
  'threat-detached-from-process': 'Menace {number} détachée du processus.',
  'threat-detached-from-process-named':
    'Menace {number} détachée du processus « {name} ».',
  'threat-detached-from-store':
    'Menace {number} détachée du magasin de données.',
  'threat-detached-from-store-named':
    'Menace {number} détachée du magasin de données « {name} ».',
  'threat-detached-from-text': 'Menace {number} détachée de la note.',
  'threat-detached-from-text-named':
    'Menace {number} détachée de la note « {name} ».',
  'threat-detached-from-flow': 'Menace {number} détachée du flux {ends}.',
  'threat-detached-from-flow-named':
    'Menace {number} détachée du flux « {name} ».',
  'threat-detached-from-trust-boundary':
    'Menace {number} détachée de la frontière de confiance.',
  'threat-detached-from-trust-boundary-named':
    'Menace {number} détachée de la frontière de confiance « {name} ».',
  'threat-stays-on-elements': 'Elle reste sur ses autres éléments.',
  'threat-stays-on-model': 'Elle s’applique encore au modèle entier.',
  'threat-detach-removed':
    'Menace {number} supprimée. Elle n’était rattachée à rien d’autre. Annuler la rétablit.',
  'record-named': '{kind} « {label} »',
  'record-unlinked':
    'Déliée : {record}. Elle reste liée à ses autres références.',
  'record-removed':
    'Supprimée : {record}. Rien d’autre ne l’utilisait. Annuler la rétablit.',
  'mitigation-added': 'Mesure {number} ajoutée.',
  'assumption-added': 'Hypothèse {number} ajoutée.',
  'copy-nothing-selected': 'Sélectionnez des éléments à copier.',
  'copy-refused': 'La sélection n’a pas pu être copiée.',
  'copy-too-large': 'La sélection est trop grande pour être copiée.',
  'copy-blocked':
    'Rien n’a été copié : le navigateur a bloqué le presse-papiers. Vérifiez l’autorisation du presse-papiers pour ce site.',
  'cut-blocked':
    'Rien n’a été coupé : le navigateur a bloqué le presse-papiers. Vérifiez l’autorisation du presse-papiers pour ce site.',
  'paste-blocked':
    'Rien n’a été collé : le navigateur a bloqué le presse-papiers. Vérifiez l’autorisation du presse-papiers pour ce site.',
  'paste-document-changed':
    'Rien n’a été collé : le modèle a changé pendant la lecture du presse-papiers. Collez de nouveau.',
  'paste-no-selection':
    'Le presse-papiers ne contient aucune sélection Saerskriven.',
  'paste-invalid':
    'Rien n’a été collé : la sélection copiée est endommagée, trop grande ou provient d’une autre version de Saerskriven.',
  'paste-no-diagram': 'Aucun diagramme dans lequel coller.',
  'paste-remap-failed':
    'Rien n’a été ajouté : les éléments copiés n’ont pas pu recevoir de nouveaux identifiants.',
  copied: 'Sélection copiée.',
  cut: 'Sélection coupée.',
  duplicated: 'Sélection dupliquée.',
  pasted: 'Sélection collée.',
  'copy-counts':
    'Éléments : {elements}. Menaces : {threats}. Liens externes exclus : {excluded}.',
  'copy-source-fields':
    'Les champs du format source hors du modèle ne sont pas copiés.',
  'cut-threat-counts': {
    one: 'Menaces copiées : {copied}, dont {removed} supprimée avec son dernier élément.',
    many: 'Menaces copiées : {copied}, dont {removed} de menaces supprimées avec leur dernier élément.',
    other:
      'Menaces copiées : {copied}, dont {removed} supprimées avec leur dernier élément.',
  },
  'cut-remains': 'Les autres flux rattachés gardent des extrémités libres.',
  'cut-abandoned':
    'Rien n’a été coupé : la sélection ou le modèle a changé pendant la copie.',
  'threats-attached': 'Menaces rattachées, non copiées : {attached}.',
  'records-counts': 'Fiches liées : {linked}. Fiches clonées : {cloned}.',
  'node-moved': 'Sélection déplacée. Nouvelle position, x : {x}, y : {y}.',
  'flow-controls': 'Commandes du canevas',
  'toggle-interactivity': 'Activer ou désactiver la modification',
  minimap: 'Vue d’ensemble du diagramme',
  handle: 'Point de connexion',
  'element-role': 'élément',
  'flow-role': 'flux',
  'resize-top': 'Redimensionner {element} par le haut',
  'resize-right': 'Redimensionner {element} par la droite',
  'resize-bottom': 'Redimensionner {element} par le bas',
  'resize-left': 'Redimensionner {element} par la gauche',
  'resize-top-left': 'Redimensionner {element} par le coin supérieur gauche',
  'resize-top-right': 'Redimensionner {element} par le coin supérieur droit',
  'resize-bottom-right': 'Redimensionner {element} par le coin inférieur droit',
  'resize-bottom-left': 'Redimensionner {element} par le coin inférieur gauche',
});
