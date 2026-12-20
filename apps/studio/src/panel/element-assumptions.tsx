import type { ElementId } from '@saerskriven/model';
import {
  announceRefusal,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { assumptionKind, elementTarget } from './records.js';
import { useRefusals, type RefusedField } from './refusals.js';
import { RecordGroup } from './threat-records.js';

/**
 * The assumptions on one element, edited as the model panel edits the
 * assumptions that apply to the model: add, link existing, text and status
 * in place, and unlink, which removes an assumption it leaves with no
 * reference. `held` is the refused draft the panel kept for this element,
 * and `onHeld` hears each change to it.
 */
export function ElementAssumptions({
  elementId,
  held,
  onHeld,
}: {
  readonly elementId: ElementId;
  readonly held: RefusedField | undefined;
  readonly onHeld: (refusal: RefusedField | undefined) => void;
}) {
  const { refusals, note } = useRefusals((refusal) => {
    onHeld(refusal);
    announceRefusal(
      refusal,
      held?.field === refusal?.field ? held?.text : undefined,
    );
  });

  return (
    <RecordGroup
      held={held}
      kind={assumptionKind}
      onChange={resetAnnouncements}
      onRefused={note}
      refusals={refusals}
      target={elementTarget(elementId)}
    />
  );
}
