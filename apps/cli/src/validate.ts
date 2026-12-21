import {
  capabilitiesOf,
  featuresNotKept,
  featureText,
  writtenSaerskrivenYamlVersion,
  type DetectedRead,
} from '@saerskriven/formats';
import { Result } from 'effect';
import { describeDivergences, readModel } from './input.js';
import { lines, succeeded, type CommandOutcome } from './outcome.js';

/**
 * `saer validate <file>`: the file read as whichever format claims its
 * content, reported as one line naming that format, the version a save of a
 * Saerskriven YAML model writes, and what the model holds. The file name is
 * never consulted, so a Saerskriven model saved as `.json` reads as well as
 * one saved as `.yaml`. A format that does not keep every feature as
 * designed adds a line naming those features and the convert step.
 */
export function validate(file: string): CommandOutcome {
  return Result.match(readModel(file), {
    onFailure: (outcome) => outcome,
    onSuccess: (read) =>
      succeeded(
        lines(summaryOf(read), ...notKeptLines(read)),
        describeDivergences(read.divergences),
      ),
  });
}

function summaryOf(read: DetectedRead): string {
  const counts = [
    counted(read.model.diagrams.length, 'diagram'),
    counted(read.model.elements.length, 'element'),
    counted(read.model.threats.length, 'threat'),
  ];
  return `${formatOf(read)}: ${counts.join(', ')}`;
}

function notKeptLines(read: DetectedRead): readonly string[] {
  const features = featuresNotKept(capabilitiesOf(read.format));
  return features.length === 0
    ? []
    : [
        `${read.format} does not keep as designed: ${features.map(featureText).join('; ')}. Convert it with saer convert --to saerskriven-yaml to keep them.`,
      ];
}

function formatOf(read: DetectedRead): string {
  return read.format === 'saerskriven-yaml'
    ? `${read.format} (saves as version ${String(writtenSaerskrivenYamlVersion(read.model))})`
    : read.format;
}

function counted(total: number, noun: string): string {
  return `${String(total)} ${noun}${total === 1 ? '' : 's'}`;
}
