import type { SaerskrivenYamlDocument } from '@saerskriven/wire-saerskriven-yaml';
import type { SaerskrivenYamlV2Assumption } from '@saerskriven/wire-saerskriven-yaml-v2';

/**
 * The assumptions of a version 1 document as version 2 holds them. An
 * element link naming no element of the document is dropped, which
 * `unknownAssumptionElementLinks` reports from the original document. Then
 * one that links neither a threat nor an element applies to the model, and
 * one that links either keeps its links and does not. The `elements` key is
 * written only where the list holds an id, as version 2 writes it.
 */
export function assumptionsWithModelLinks(
  document: SaerskrivenYamlDocument,
): SaerskrivenYamlV2Assumption[] {
  const known = elementIdsOf(document);
  return document.assumptions.map(
    ({ id, prose, status, threats, elements }) => {
      const kept = elements.filter((element) => known.has(element));
      return {
        id,
        prose,
        status,
        threats,
        ...(kept.length === 0 ? {} : { elements: kept }),
        appliesToModel: threats.length === 0 && kept.length === 0,
      };
    },
  );
}

/** The ids of every element the diagrams of a version 1 document draw. */
export function elementIdsOf(
  document: SaerskrivenYamlDocument,
): ReadonlySet<string> {
  return new Set(
    document.diagrams.flatMap(({ elements }) => elements.map(({ id }) => id)),
  );
}
