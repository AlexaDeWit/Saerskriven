import { catalogue } from '@saerskriven/i18n';
import { defaultMessages } from './contract.js';

export const defaultsEnCA = catalogue(defaultMessages)('en-CA')({
  'untitled-model': 'Untitled',
  'untitled-diagram': 'Untitled diagram',
  'untitled-file': 'threat-model',
  'new-actor': 'New actor',
  'new-process': 'New process',
  'new-store': 'New store',
  'new-note': 'Note',
  'new-note-text': 'New note',
  'new-boundary-box': 'New trust boundary',
  'new-boundary-curve': 'New trust boundary curve',
  'new-flow': 'New flow',
  'new-threat': 'New threat',
  'start-actor': 'Actor',
  'start-store': 'Store',
  'start-flow': 'Records',
  'start-threat': 'The actor sends records nothing has checked',
});
