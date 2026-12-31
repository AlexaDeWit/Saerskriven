import { escapedForTerminal, type DetectedRead } from '@saerskriven/formats';
import { comparisonLines } from '@saerskriven/mcp';
import { compareModels } from '@saerskriven/model';
import { Result } from 'effect';
import { describeDivergences, readModel } from './input.js';
import {
  differed,
  invalidInput,
  lines,
  succeeded,
  type CommandOutcome,
} from './outcome.js';

/**
 * `saer compare <first> <second>`: two Saerskriven YAML models that share
 * the ids of the records both hold on purpose, compared record by record.
 * Each record both hold under one id that disagrees is reported with the
 * fields that differ and both values, and the command exits 3 where any does.
 * A file in another format exits 1, since only the native format names its
 * records by ids the author chose. Nothing is written.
 */
export function compare(first: string, second: string): CommandOutcome {
  return Result.match(
    Result.flatMap(nativeModel(first), (one) =>
      Result.map(nativeModel(second), (other) => [one, other] as const),
    ),
    {
      onFailure: (outcome) => outcome,
      onSuccess: ([one, other]) => {
        const comparison = compareModels(one.model, other.model);
        const out = lines(...comparisonLines(first, second, comparison));
        const err = warningsOf(first, one) + warningsOf(second, other);
        return comparison.differences.length > 0
          ? differed(out, err)
          : succeeded(out, err);
      },
    },
  );
}

function nativeModel(
  file: string,
): Result.Result<DetectedRead, CommandOutcome> {
  return Result.flatMap(readModel(file), (read) =>
    read.format === 'saerskriven-yaml'
      ? Result.succeed(read)
      : Result.fail(
          invalidInput(
            lines(
              `error: ${escapedForTerminal(file)} reads as ${read.format}, and only Saerskriven YAML files are compared. Convert it first with saer convert.`,
            ),
          ),
        ),
  );
}

function warningsOf(file: string, read: DetectedRead): string {
  const warning = describeDivergences(read.divergences, 'full');
  return warning === '' ? '' : lines(`${escapedForTerminal(file)}:`) + warning;
}
