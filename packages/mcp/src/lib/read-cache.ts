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
 * hash of the bytes, so a changed file always parses again. Only a
 * successful read is kept.
 *
 * Every read tool, resource and prompt shares one parse, so none may change
 * the model or the divergences it is handed: the next call would read the
 * change. `read-budget.spec.ts` calls each of them, the diagram resource and
 * the share link, and checks that the shared parse of each file they read
 * still equals a fresh one. The parse is not frozen:
 * V8 runs `some` and `includes` over a frozen array several times slower,
 * which made a review of a large model three times slower. Edits keep a
 * fresh parse, since they write back through the codec and the wire
 * document.
 */
export const heldRead: ModelParse = (text, revision) => {
  const known = held.get(revision);
  if (known !== undefined) {
    held.delete(revision);
    held.set(revision, known);
    return Result.succeed(known);
  }
  return Result.map(readAnyFormat(text), (read) => {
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
