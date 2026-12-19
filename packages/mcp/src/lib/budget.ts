import { prefaced } from './preface.js';

/**
 * The most UTF-8 bytes the text of one read result carries, its opening
 * data line included: 16 KB, about 4,000 tokens. A list that would pass it
 * stops early and carries the offset to read on from, so a result stays
 * well under the size at which a host starts to warn, even with its
 * `structuredContent` beside it.
 */
export const readBudget = 16 * 1024;

const encoder = new TextEncoder();

/** The UTF-8 size of a text result's lines as the server sends them. */
export function textBytes(lines: readonly string[]): number {
  return encoder.encode(prefaced(lines)).length;
}

/**
 * Whether a text result's lines fit `budget`, which is {@link readBudget}
 * unless a caller shares the budget out, as a prompt does between its parts.
 */
export function withinBudget(
  lines: readonly string[],
  budget: number = readBudget,
): boolean {
  return textBytes(lines) <= budget;
}

/**
 * The most of the first `count` rows a result can carry within `budget`,
 * where `linesWith` renders the result holding that many. It is never less
 * than one while there is a row, so a page always moves on even where one row
 * alone passes the budget.
 */
export function rowsWithinBudget(
  count: number,
  linesWith: (rows: number) => readonly string[],
  budget: number = readBudget,
): number {
  if (count <= 1 || withinBudget(linesWith(count), budget)) {
    return count;
  }
  let fitting = 1;
  let low = 2;
  let high = count - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (withinBudget(linesWith(middle), budget)) {
      fitting = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return fitting;
}
