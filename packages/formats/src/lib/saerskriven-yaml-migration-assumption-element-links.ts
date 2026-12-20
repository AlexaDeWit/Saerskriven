import { assumptionIdSchema } from '@saerskriven/model';
import type { SaerskrivenYamlDocument } from '@saerskriven/wire-saerskriven-yaml';
import type { Divergence } from './divergence.js';
import { elementIdsOf } from './saerskriven-yaml-migration-assumption-model-links.js';

/**
 * One `narrowed` divergence for each assumption of a version 1 document
 * whose `elements` list names an element the document does not hold,
 * carrying those ids in list order, once each. The migration drops them and
 * keeps the assumption's other links. An assumption whose id the model does
 * not accept is skipped, since a read of that document refuses it.
 */
export function unknownAssumptionElementLinks(
  document: SaerskrivenYamlDocument,
): Divergence[] {
  const known = elementIdsOf(document);
  return document.assumptions.flatMap((assumption): Divergence[] => {
    const unknown = [
      ...new Set(assumption.elements.filter((element) => !known.has(element))),
    ];
    const id = assumptionIdSchema.safeParse(assumption.id);
    return unknown.length === 0 || !id.success
      ? []
      : [
          {
            subject: { kind: 'assumption', id: id.data },
            detail: {
              code: 'assumption-element-links-unknown',
              parameters: { elements: unknown },
            },
            reason: 'narrowed',
          },
        ];
  });
}
