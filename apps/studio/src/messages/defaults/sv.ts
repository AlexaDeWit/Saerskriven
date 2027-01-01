import { catalogue } from '@saerskriven/i18n';
import { defaultMessages } from './contract.js';

export const defaultsSv = catalogue(defaultMessages)('sv')({
  'untitled-model': 'Namnlös',
  'untitled-diagram': 'Namnlöst diagram',
  'untitled-file': 'hotmodell',
  'new-actor': 'Ny aktör',
  'new-process': 'Ny process',
  'new-store': 'Nytt datalager',
  'new-note': 'Notering',
  'new-note-text': 'Ny notering',
  'new-boundary-box': 'Ny förtroendegräns',
  'new-boundary-curve': 'Ny förtroendegränskurva',
  'new-flow': 'Nytt flöde',
  'new-threat': 'Nytt hot',
  'start-actor': 'Aktör',
  'start-store': 'Datalager',
  'start-flow': 'Poster',
  'start-threat': 'Aktören skickar poster som ingen har kontrollerat',
});
