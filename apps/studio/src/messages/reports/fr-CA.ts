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
  unplaced:
    'Une extrémité de flux désigne un élément que le canevas ne dessine pas comme une boîte, alors ce flux n’est pas dans le dessin.',
  'unplaced-source': 'La source du flux {flow} désigne {element}.',
  'unplaced-target': 'La destination du flux {flow} désigne {element}.',
  undrawn: {
    one: 'Les polices fournies ne peuvent pas dessiner {count} caractère, remplacé par une case vide : {characters}',
    many: 'Les polices fournies ne peuvent pas dessiner {count} de caractères, remplacés par des cases vides : {characters}',
    other:
      'Les polices fournies ne peuvent pas dessiner {count} caractères, remplacés par des cases vides : {characters}',
  },
  'svg-file': 'Image SVG',
  'png-file': 'Image PNG',
  'markdown-file': 'Document Markdown',
  'typst-file': 'Document Typst',
  'pdf-file': 'Document PDF',
});
