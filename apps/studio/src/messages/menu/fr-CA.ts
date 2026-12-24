import { catalogue } from '@saerskriven/i18n';
import { menuMessages } from './contract.js';

export const menuFrCA = catalogue(menuMessages)('fr-CA')({
  menu: 'Menu',
  'menu-unsaved': 'Menu, modifications non enregistrées',
  'view-source': 'Voir le code source sur GitHub',
  cancel: 'Annuler',
  'discard-and-open': 'Abandonner les modifications et ouvrir',
  'discard-and-new': 'Abandonner les modifications et créer un nouveau modèle',
  'discard-and-open-file': 'Abandonner les modifications et ouvrir {name}',
  'recent-files': 'Fichiers récents',
  'clear-recent-files': 'Effacer les fichiers récents',
  'save-as-format': 'Enregistrer en {format}',
  'file-state-dirty': '{format}, modifications non enregistrées',
  'file-state-clean': '{format}, aucune modification non enregistrée',
  export: 'Exporter',
  'selection-actions': 'Actions pour la sélection',
  appearance: 'Apparence',
  'appearance-chosen': 'Apparence : {mode}',
  'language-chosen': 'Langue : {language}',
  'snap-on': 'Alignement sur la grille : activé',
  'snap-off': 'Alignement sur la grille : désactivé',
  diagram: 'Diagramme',
  'no-diagram': 'Aucun diagramme',
  'diagram-named': 'Diagramme : {title}',
  'delete-diagram-with': 'Le supprimer avec {things}',
  'markdown-register-description':
    'Exporter le registre des menaces sans diagrammes.',
  'markdown-complete-description':
    'Exporter tous les diagrammes en Mermaid, suivis du registre des menaces.',
});
