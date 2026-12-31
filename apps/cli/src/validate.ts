import {
  capabilitiesOf,
  featuresNotKept,
  featureText,
  writtenSaerskrivenYamlVersion,
  type DetectedRead,
  type DivergenceReport,
} from '@saerskriven/formats';
import { Result } from 'effect';
import { z } from 'zod';
import { describeDivergences, readModel, reportOptionSchema } from './input.js';
import { lines, succeeded, type CommandOutcome } from './outcome.js';

/** What `saer validate` takes, checked before anything is read. */
export const validateOptionsSchema = z.object({
  report: reportOptionSchema.optional(),
});

/** The options a validation was asked for. */
export type ValidateOptions = z.infer<typeof validateOptionsSchema>;

/**
 * `saer validate <file>`: the file read as whichever format claims its
 * content, reported as one line naming that format, the version a save of a
 * Saerskriven YAML model writes, and what the model holds. The file name is
 * never consulted, so a Saerskriven model saved as `.json` reads as well as
 * one saved as `.yaml`. A format that does not keep every feature as
 * designed adds a line saying so, with the convert step, and names those
 * features where `report` is `full`. The same option lists every divergence
 * of the read, which are otherwise one line for each kind.
 */
export function validate(
  file: string,
  { report = 'kinds' }: ValidateOptions = {},
): CommandOutcome {
  return Result.match(readModel(file), {
    onFailure: (outcome) => outcome,
    onSuccess: (read) =>
      succeeded(
        lines(summaryOf(read), ...notKeptLines(read, report)),
        describeDivergences(read.divergences, report),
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

function notKeptLines(
  { format }: DetectedRead,
  report: DivergenceReport,
): readonly string[] {
  const features = featuresNotKept(capabilitiesOf(format));
  const convertStep = 'saer convert --to saerskriven-yaml keeps everything';
  if (features.length === 0) {
    return [];
  }
  return report === 'full'
    ? [
        `${format} keeps less than Saerskriven YAML, and ${convertStep}. It does not keep as designed:`,
        ...features.map((feature) => `- ${featureText(feature)}`),
      ]
    : [
        `${format} keeps less than Saerskriven YAML, and ${convertStep}. Pass --report full for the list.`,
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
