import { catalogue } from '@saerskriven/i18n';
import { warningMessages } from './contract.js';

export const warningEnCA = catalogue(warningMessages)('en-CA')({
  unplaced:
    'warning: a flow endpoint names an element the canvas draws as no box, so its flow is not in the drawing.',
  'unplaced-source': 'flow {flow} source names {element}',
  'unplaced-target': 'flow {flow} target names {element}',
  undrawn: {
    one: 'warning: the bundled fonts cannot draw {count} character, which shows as an empty box: {characters}',
    other:
      'warning: the bundled fonts cannot draw {count} characters, which show as empty boxes: {characters}',
  },
});
