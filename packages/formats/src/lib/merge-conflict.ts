import { ReadFailure } from './codec.js';

const conflictMarker = /^\uFEFF?<{7} /mu;

/** Whether a merge conflict was left in `text`, by the line that opens one. */
export function holdsConflict(text: string): boolean {
  return conflictMarker.test(text);
}

/**
 * `failure` with the line of the first merge conflict left in `text`, where it
 * is of a text that does not parse.
 */
export function withConflict(failure: ReadFailure, text: string): ReadFailure {
  if (!ReadFailure.$is('MalformedText')(failure)) {
    return failure;
  }
  const marker = text.search(conflictMarker);
  return marker === -1
    ? failure
    : ReadFailure.MalformedText({
        message: failure.message,
        conflict: text.slice(0, marker).split(/\r\n|\r|\n/u).length,
      });
}
