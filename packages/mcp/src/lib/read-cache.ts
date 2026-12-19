import { readAnyFormat, type DetectedRead } from '@saerskriven/formats';
import { Result } from 'effect';
import type { ModelParse } from './workspace.js';

/** How many distinct model files a server keeps parsed at once. */
export const heldReads = 4;

const held = new Map<string, DetectedRead>();

/**
 * {@link readAnyFormat}, answered from the last {@link heldReads} parses
 * where the bytes carry a revision one of them was made from. An agent that
 * draws or searches one model again and again reads the same file each call,
 * and parsing it is most of a call's work on a large model. The key is the
 * hash of the bytes, so a changed file always parses again.
 *
 * Every read tool shares one parse, so its model and divergences are frozen
 * through and through: a tool that changed one would throw, rather than
 * change what the next call reads. The codec and the wire document are not
 * frozen, and no read tool reaches them. Only a successful read is kept.
 */
export const heldRead: ModelParse = (text, revision) => {
  const known = held.get(revision);
  if (known !== undefined) {
    held.delete(revision);
    held.set(revision, known);
    return Result.succeed(known);
  }
  return Result.map(readAnyFormat(text), (read) => {
    deepFrozen(read.model);
    deepFrozen(read.divergences);
    held.set(revision, read);
    for (const oldest of held.keys()) {
      if (held.size <= heldReads) {
        break;
      }
      held.delete(oldest);
    }
    return read;
  });
};

function deepFrozen(value: unknown): void {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) {
    return;
  }
  Object.freeze(value);
  for (const inner of Object.values(value)) {
    deepFrozen(inner);
  }
}
