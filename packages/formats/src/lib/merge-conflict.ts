import { ReadFailure } from './codec.js';

/**
 * `failure` with the line of the first merge conflict left in `text`, where it
 * is of a text that does not parse.
 */
export function withConflict(failure: ReadFailure, text: string): ReadFailure {
  if (!ReadFailure.$is('MalformedText')(failure)) {
    return failure;
  }
  const marker = text.search(/^<{7} /mu);
  return marker === -1
    ? failure
    : ReadFailure.MalformedText({
        message: failure.message,
        conflict: text.slice(0, marker).split(/\r\n|\r|\n/u).length,
      });
}
