import { catalogue } from '@saerskriven/i18n';
import { defaultMessages } from './contract.js';

export const defaultsFrCA = catalogue(defaultMessages)('fr-CA')({
  'untitled-model': 'Sans titre',
  'untitled-diagram': 'Diagramme sans titre',
  'untitled-file': 'modèle-de-menaces',
  'new-actor': 'Nouvel acteur',
  'new-process': 'Nouveau processus',
  'new-store': 'Nouveau magasin de données',
  'new-note': 'Note',
  'new-note-text': 'Nouvelle note',
  'new-boundary-box': 'Nouvelle frontière de confiance',
  'new-boundary-curve': 'Nouvelle courbe de frontière de confiance',
  'new-flow': 'Nouveau flux',
  'new-threat': 'Nouvelle menace',
  'start-actor': 'Acteur',
  'start-store': 'Magasin',
  'start-flow': 'Enregistrements',
  'start-threat': 'L’acteur envoie des enregistrements que rien n’a vérifiés',
});
