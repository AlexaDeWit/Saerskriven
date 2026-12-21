import { Result } from 'effect';
import { reasonOf } from './reason.js';

/**
 * Writes `text` to the system clipboard, or answers the text the browser
 * refused the write with.
 */
export async function writeClipboard(
  text: string,
): Promise<Result.Result<void, string>> {
  try {
    await navigator.clipboard.writeText(text);
    return Result.succeed(undefined);
  } catch (cause) {
    return Result.fail(reasonOf(cause));
  }
}
