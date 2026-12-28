import { useRef, useState } from 'react';
import type { RefusedDraft } from '../ui/text-field.js';
import type { RecordFieldName } from './records.js';

const textFields = ['Title', 'Description', 'Owner', 'Contributors'] as const;

type TextFieldName = (typeof textFields)[number] | RecordFieldName;

/** A refused draft with the field it was typed in, which is what puts it back. */
export type RefusedField = RefusedDraft & { readonly field: TextFieldName };

type Refusals = ReadonlyMap<TextFieldName, RefusedDraft>;

type RefusalChange = readonly [TextFieldName, RefusedDraft | undefined];

/** The draft held for `field`, where the held refusal was typed there. */
export function draftIn(
  held: RefusedField | undefined,
  field: TextFieldName,
): string | undefined {
  return held?.field === field ? held.text : undefined;
}

/**
 * The refusals one editor's text fields hold. Every note reports to
 * `onRefusal` the first refusal still held, the editor's own fields ahead of a
 * record's, which is the draft the panel keeps once the editor is gone. The
 * notes are state of the component that calls this, which is the one that
 * mounts those fields, so none outlives the fields it is about. A save reports
 * for several fields before the next render, so each note reads the one before.
 */
export function useRefusals(
  onRefusal: (refused: RefusedField | undefined) => void,
): {
  readonly refusals: Refusals;
  readonly note: (changes: readonly RefusalChange[]) => void;
  readonly refused: (
    field: TextFieldName,
  ) => (draft: RefusedDraft | undefined) => void;
} {
  const [refusals, setRefusals] = useState<Refusals>(new Map());
  const latest = useRef(refusals);

  const note = (changes: readonly RefusalChange[]): void => {
    const before = latest.current;
    const noted = new Map(before);
    for (const [field, draft] of changes) {
      if (draft === undefined) {
        noted.delete(field);
      } else {
        noted.set(field, draft);
      }
    }
    if (
      changes.some(([field, draft]) => draft !== undefined || before.has(field))
    ) {
      latest.current = noted;
      setRefusals(noted);
    }
    onRefusal(firstRefusal(noted));
  };

  return {
    refusals,
    note,
    refused: (field) => (draft) => {
      note([[field, draft]]);
    },
  };
}

function firstRefusal(refusals: Refusals): RefusedField | undefined {
  const field =
    textFields.find((name) => refusals.has(name)) ??
    refusals.keys().next().value;
  const draft = field === undefined ? undefined : refusals.get(field);
  return field === undefined || draft === undefined
    ? undefined
    : { field, ...draft };
}
