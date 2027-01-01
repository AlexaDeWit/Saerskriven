import type { ElementId } from '@saerskriven/model';
import {
  announceRefusal,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { wordsKey, type Adding } from './adding.js';
import { assumptionKind, elementTarget } from './records.js';
import { useRefusals, type RefusedField } from './refusals.js';
import { RecordGroup } from './threat-records.js';

/**
 * The assumptions on one element, edited as the model panel edits the
 * assumptions that apply to the model: text and status in place, and unlink,
 * which removes an assumption it leaves with no reference. `adding` finds or
 * writes one. `held` is the refused draft the panel kept for this element,
 * and `onHeld` hears each change to it.
 */
export function ElementAssumptions({
  elementId,
  adding,
  held,
  onHeld,
}: {
  readonly elementId: ElementId;
  readonly adding: Adding;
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
      adding={adding}
      held={held}
      kind={assumptionKind}
      onChange={resetAnnouncements}
      onRefused={note}
      refusals={refusals}
      row={wordsKey.details(elementId)}
      target={elementTarget(elementId)}
    />
  );
}
