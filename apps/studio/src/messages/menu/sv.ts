import { catalogue } from '@saerskriven/i18n';
import { menuMessages } from './contract.js';

export const menuSv = catalogue(menuMessages)('sv')({
  menu: 'Meny',
  'menu-unsaved': 'Meny, osparade ändringar',
  'view-source': 'Visa källkoden på GitHub',
  cancel: 'Avbryt',
  'discard-and-open': 'Kasta ändringarna och öppna',
  'discard-and-new': 'Kasta ändringarna och skapa en ny modell',
  'discard-and-open-file': 'Kasta ändringarna och öppna {name}',
  'recent-files': 'Senaste filer',
  'clear-recent-files': 'Rensa senaste filer',
  'save-as-format': 'Spara som {format}',
  'file-state-dirty': '{format}, osparade ändringar',
  'file-state-clean': '{format}, inga osparade ändringar',
  export: 'Exportera',
  'selection-actions': 'Åtgärder för markeringen',
  appearance: 'Utseende',
  'appearance-chosen': 'Utseende: {mode}',
  'language-chosen': 'Språk: {language}',
  'snap-on': 'Fäst mot rutnätet: på',
  'snap-off': 'Fäst mot rutnätet: av',
  diagram: 'Diagram',
  'no-diagram': 'Inget diagram',
  'diagram-named': 'Diagram: {title}',
  'delete-diagram-with': 'Ta bort det tillsammans med {things}',
  'markdown-register-description': 'Exportera hotregistret utan diagram.',
  'markdown-complete-description':
    'Exportera alla diagram som Mermaid, följt av hotregistret.',
});
