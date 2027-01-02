import type { Assumption, Element, Model } from '@saerskriven/model';
import {
  propertyValue,
  type ElementPropertyDrafts,
} from './element-properties.js';
import { recordFieldIn } from './records.js';
import type { RefusedField } from './refusals.js';
import type { HeldDrafts } from './threat-list.js';

/** The refused drafts the overlay keeps: on threats, on elements and on the model. */
export type KeptRefusals = {
  readonly drafts: HeldDrafts;
  readonly propertyDrafts: ElementPropertyDrafts;
  readonly model: RefusedField | undefined;
};

type Links = Pick<Assumption, 'threats' | 'elements' | 'appliesToModel'>;

/**
 * Whether a refused draft is kept for a field `model` still has, so that its
 * text is there when the field is shown again. A draft on a property goes once
 * an edit has landed under it, as its field puts it away then.
 */
export function holdsRefusals(
  { drafts, propertyDrafts, model: modelDraft }: KeptRefusals,
  model: Model,
): boolean {
  return (
    (modelDraft !== undefined &&
      recordStands(
        modelDraft.field,
        model,
        ({ appliesToModel }) => appliesToModel,
      )) ||
    [...drafts].some(
      ([on, { field, threatId }]) =>
        recordStands(field, model, ({ threats }) =>
          threats.includes(threatId),
        ) &&
        model.threats.some(
          ({ id, elements }) =>
            id === threatId && (on === undefined || elements.includes(on)),
        ),
    ) ||
    [...propertyDrafts].some(([elementId, held]) => {
      const element = model.elements.find(({ id }) => id === elementId);
      return (
        element !== undefined &&
        [...held].some(([name, draft]) =>
          propertyStands(element, name, draft, model),
        )
      );
    })
  );
}

function propertyStands(
  element: Element,
  name: string,
  { field, value }: { readonly field?: string; readonly value?: string },
  model: Model,
): boolean {
  return (
    propertyValue(element, name) === value &&
    recordStands(field, model, ({ elements }) => elements.includes(element.id))
  );
}

function recordStands(
  field: string | undefined,
  model: Model,
  shown: (record: Links) => boolean,
): boolean {
  const mitigation = recordFieldIn(field, 'mitigation');
  const assumption = recordFieldIn(field, 'assumption');
  return (
    (mitigation === undefined ||
      model.mitigations.some(
        ({ id, threats }) =>
          id === mitigation.recordId &&
          shown({ threats, elements: [], appliesToModel: false }),
      )) &&
    (assumption === undefined ||
      model.assumptions.some(
        (held) => held.id === assumption.recordId && shown(held),
      ))
  );
}
