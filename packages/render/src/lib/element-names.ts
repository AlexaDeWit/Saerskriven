import {
  flowEndName,
  flowEnds,
  isEmptyName,
  unlabelledFlow,
  type Element,
  type ElementId,
} from '@saerskriven/model';
import type { ExportText } from '../messages/catalogues.js';

/**
 * What a document calls an element: its name, a flow left unlabelled by its
 * two ends, and any other element without a name by its id.
 */
export function nameOfElement(
  id: ElementId,
  elements: ReadonlyMap<ElementId, Element>,
  messages: ExportText,
): string {
  const element = elements.get(id);
  const flow = element === undefined ? undefined : unlabelledFlow(element);
  if (flow !== undefined) {
    const { source, target, bidirectional } = flowEnds(flow, elements);
    const free = messages.t('register.free-point');
    return messages.t(
      bidirectional ? 'register.flow-between' : 'register.flow-from-to',
      { source: flowEndName(source, free), target: flowEndName(target, free) },
    );
  }
  return element === undefined || isEmptyName(element.name) ? id : element.name;
}
