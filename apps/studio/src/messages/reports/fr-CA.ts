import { catalogue } from '@saerskriven/i18n';
import { reportMessages } from './contract.js';

export const reportsFrCA = catalogue(reportMessages)('fr-CA')({
  region: 'Rapports de fichier',
  converted: 'Converti à l’ouverture :',
  opened: 'Non affiché dans le studio :',
  'opened-read-only':
    'Un fichier {format} s’ouvre comme un nouveau modèle. Saerskriven n’écrit pas en {format}, alors Enregistrer crée un fichier Saerskriven. Le fichier ouvert reste tel quel.',
  saved: 'Non conservé par cet enregistrement :',
  'convert-region': 'Offre de conversion',
  'convert-offer':
    'Un fichier {format} ne peut pas garder tout ce que tient un modèle Saerskriven, alors le studio laisse ceci de côté tant que ce fichier est ouvert : {features}.',
  'convert-offer-save':
    'Convertir en fait un modèle Saerskriven et demande où l’enregistrer, à côté de ce fichier, qui reste tel quel.',
  'dismiss-convert': 'Masquer l’offre de conversion',
  'dismiss-report': 'Masquer le rapport',
  'dismiss-export': 'Masquer le rapport d’exportation',
  'write-refused': 'Saerskriven n’a pas pu écrire l’exportation.',
  'compiler-unavailable': 'Saerskriven n’a pas pu charger le compilateur PDF.',
  'rasterizer-unavailable':
    'Saerskriven n’a pas pu charger le rastériseur SVG.',
  'asset-answered': '{url} a répondu {status}.',
  'face-missing':
    'Cette version du studio ne contient pas {face}, la police du texte.',
  'compile-refused': 'Saerskriven n’a pas pu compiler le PDF.',
  'no-pdf': 'Le compilateur Typst n’a produit aucun PDF.',
  'draw-refused': 'Saerskriven n’a pas pu dessiner le PNG.',
  shared: {
    one: 'Le lien vers le modèle est dans le presse-papiers : {length} caractère.',
    many: 'Le lien vers le modèle est dans le presse-papiers : {length} de caractères.',
    other:
      'Le lien vers le modèle est dans le presse-papiers : {length} caractères.',
  },
  'shared-disclosure':
    'Quiconque détient le lien peut lire le modèle en entier.',
  'share-too-large':
    'Le modèle est trop volumineux pour un lien. Enregistrez-le dans un fichier pour le partager.',
  'share-refused': 'Saerskriven n’a pas pu écrire le lien.',
  'share-clipboard-refused':
    'Le navigateur n’a pas permis à Saerskriven de mettre le lien dans le presse-papiers.',
  'dismiss-share': 'Masquer le rapport du lien',
  'shared-diagram': {
    one: 'Le lien vers le diagramme {diagram} est dans le presse-papiers : {length} caractère.',
    many: 'Le lien vers le diagramme {diagram} est dans le presse-papiers : {length} de caractères.',
    other:
      'Le lien vers le diagramme {diagram} est dans le presse-papiers : {length} caractères.',
  },
  'shared-diagram-left-out': 'Le lien laisse de côté {items}.',
  'shared-diagram-model-wide':
    'Le lien contient aussi ce qui s’applique à tout le modèle : {items}.',
  'shared-diagram-freed-ends': {
    one: '{count} extrémité de flux reliée à un élément d’un autre diagramme devient une extrémité libre dans le lien, là où elle était dessinée.',
    many: '{count} d’extrémités de flux reliées à des éléments d’autres diagrammes deviennent des extrémités libres dans le lien, là où elles étaient dessinées.',
    other:
      '{count} extrémités de flux reliées à des éléments d’autres diagrammes deviennent des extrémités libres dans le lien, là où elles étaient dessinées.',
  },
  'shared-diagram-disclosure':
    'Quiconque détient le lien peut lire tout ce qu’il contient.',
  'count-other-diagrams': {
    one: '{count} autre diagramme',
    many: '{count} d’autres diagrammes',
    other: '{count} autres diagrammes',
  },
  'count-elements': {
    one: '{count} élément',
    many: '{count} d’éléments',
    other: '{count} éléments',
  },
  'count-threats': {
    one: '{count} menace',
    many: '{count} de menaces',
    other: '{count} menaces',
  },
  'count-mitigations': {
    one: '{count} mesure',
    many: '{count} de mesures',
    other: '{count} mesures',
  },
  'count-assumptions': {
    one: '{count} hypothèse',
    many: '{count} d’hypothèses',
    other: '{count} hypothèses',
  },
  unplaced:
    'Une extrémité de flux désigne un élément que le canevas ne dessine pas comme une boîte, alors ce flux n’est pas dans le dessin.',
  'unplaced-source': 'La source du flux {flow} désigne {element}.',
  'unplaced-target': 'La destination du flux {flow} désigne {element}.',
  'svg-file': 'Image SVG',
  'png-file': 'Image PNG',
  'markdown-file': 'Document Markdown',
  'typst-file': 'Document Typst',
  'pdf-file': 'Document PDF',
});
