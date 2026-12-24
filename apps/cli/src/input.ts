import {
  DetectionFailure,
  escapedForTerminal,
  exceededReadLimit,
  hasDiverged,
  quotedForTerminal,
  readAnyFormat,
  readOrImport,
  renderDivergences,
  renderReadFailure,
  type DetectedRead,
  type Divergence,
  type ImportResult,
  type ReadFailure,
} from '@saerskriven/formats';
import { Result } from 'effect';
import { readTextFile, withinReadBound } from './files.js';
import {
  invalidInput,
  lines,
  usageError,
  type CommandOutcome,
} from './outcome.js';

/**
 * The file read as whichever format claims its content, or the outcome the
 * edge reports instead. An unreadable path exits 2, and a text no codec
 * claims, past a read bound, or refused by its codec exits 1. Either way the
 * first line starts with `error:` and names the file.
 */
export function readModel(
  file: string,
): Result.Result<DetectedRead, CommandOutcome> {
  return readWith(file, readAnyFormat);
}

/**
 * The file read as {@link readModel} reads it, or converted from OTM or
 * TM-BOM where no codec claims it and its root names one of those formats.
 */
export function readConvertible(
  file: string,
): Result.Result<DetectedRead | ImportResult, CommandOutcome> {
  return readWith(file, readOrImport);
}

/** The line a report of divergences opens with. */
export const divergedWarning =
  'warning: the file and the model do not correspond exactly.';

/**
 * The divergences a read recorded, as a warning, and nothing at all where
 * the file and the model correspond exactly. A divergence is not a failure:
 * the file was read, and this says what the reading cost.
 */
export function describeDivergences(
  divergences: readonly Divergence[],
): string {
  return hasDiverged(divergences)
    ? lines(divergedWarning, renderDivergences(divergences))
    : '';
}

function readWith<Read>(
  file: string,
  read: (text: string) => Result.Result<Read, ReadFailure | DetectionFailure>,
): Result.Result<Read, CommandOutcome> {
  return Result.flatMap(withinSizeBound(file), () =>
    Result.match(readTextFile(file), {
      onFailure: (reason) => Result.fail(usageError(lines(`error: ${reason}`))),
      onSuccess: (text) =>
        Result.mapError(read(text), (failure) =>
          invalidInput(describeReadFailure(file, failure)),
        ),
    }),
  );
}

function withinSizeBound(file: string): Result.Result<void, CommandOutcome> {
  return withinReadBound(file, (observed) =>
    invalidInput(
      describeReadFailure(file, exceededReadLimit('maxTextBytes', observed)),
    ),
  );
}

function describeReadFailure(
  file: string,
  failure: ReadFailure | DetectionFailure,
): string {
  return lines(
    `error: ${escapedForTerminal(file)} was not read.`,
    ...renderReadFailure(failure),
    ...(DetectionFailure.$is('NoFormatClaimed')(failure) &&
    failure.importable !== undefined
      ? [
          `Convert it first: saer convert ${/\s/u.test(file) ? quotedForTerminal(file) : escapedForTerminal(file)} --to saerskriven-yaml --out <new file>`,
        ]
      : []),
  );
}
