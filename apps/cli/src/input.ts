import {
  DetectionFailure,
  divergenceKinds,
  divergenceReportSchema,
  escapedForTerminal,
  exceededReadLimit,
  groupsAny,
  hasDiverged,
  quotedForTerminal,
  readAnyFormat,
  readOrImport,
  renderReadFailure,
  type DetectedRead,
  type Divergence,
  type DivergenceReport,
  type ImportResult,
  type ReadFailure,
} from '@saerskriven/formats';
import { Result } from 'effect';
import { z } from 'zod';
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

/** The `--report` option, as every command that reports divergences takes it. */
export const reportOptionSchema = z.enum(divergenceReportSchema.options, {
  error: `must be ${divergenceReportSchema.options.join(' or ')}`,
});

const divergedWarning =
  'warning: the file and the model do not correspond exactly.';

/**
 * The divergences a read or a conversion recorded, as a warning, and nothing
 * at all where the file and the model correspond exactly: one line for each
 * kind, or for each entry where `report` is `full`. A divergence is not a
 * failure, so this says only what the reading cost.
 */
export function describeDivergences(
  divergences: readonly Divergence[],
  report: DivergenceReport,
): string {
  const kinds = divergenceKinds(divergences, report);
  return hasDiverged(divergences)
    ? lines(
        divergedWarning,
        ...kinds.map(({ text }) => text),
        ...(groupsAny(kinds)
          ? ['Pass --report full to list each one with the record it is about.']
          : []),
      )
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
