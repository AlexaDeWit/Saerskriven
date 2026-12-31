import {
  escapedForTerminal,
  groupsAny,
  importFormatSchema,
  readOrImport,
  quotedForTerminal,
  renderReadFailure,
  writtenSaerskrivenYamlVersion,
  type Divergence,
} from '@saerskriven/formats';
import type { Model } from '@saerskriven/model';
import { Result, pipe } from 'effect';
import { z } from 'zod';
import { countList, totalsOf, totalsSchema } from './inspect.js';
import { pathReach } from './path-arguments.js';
import {
  createdModel,
  movedToVersion3Lines,
  movedToVersion3Schema,
  renderWriteReport,
  writeReportSchema,
} from './write.js';
import {
  readTextFile,
  renderWorkspaceFailure,
  type ModelWorkspace,
} from './workspace.js';

export const importArgumentsSchema = z.object({
  file: z
    .string()
    .describe(`The OTM, TM-BOM or Threat Dragon file to convert. ${pathReach}`),
  target: z
    .string()
    .optional()
    .describe(
      `Where to write the converted model, by default beside \`file\` under its stem with .yaml, or with .saerskriven.yaml where \`file\` ends in .yaml. ${pathReach} The call is refused when a file is already there.`,
    ),
});

export type ImportArguments = z.infer<typeof importArgumentsSchema>;

const convertedFormatSchema = z.enum([
  ...importFormatSchema.options,
  'threat-dragon',
]);

export const importResultSchema = writeReportSchema.extend({
  source: z.object({ file: z.string(), format: convertedFormatSchema }),
  totals: totalsSchema.describe('What the converted model holds.'),
  movedToVersion3: movedToVersion3Schema.describe(
    'Given where the converted model was written as Saerskriven YAML version 3, because it holds what version 2 cannot, such as an element on more than one diagram. A release that reads only versions 1 and 2 refuses the file whole.',
  ),
});

export type ImportResult = z.infer<typeof importResultSchema>;

/**
 * Convert into a new model without replacing an existing target, which
 * defaults to the source beside itself as .yaml. A Saerskriven YAML source is
 * refused, since it needs no conversion.
 */
export function importIntoModel(
  workspace: ModelWorkspace,
  args: ImportArguments,
): Result.Result<ImportResult, readonly string[]> {
  return pipe(
    readTextFile(workspace, args.file),
    Result.mapError(renderWorkspaceFailure),
    Result.flatMap((source) =>
      Result.mapError(converted(source.text), (failure) => [
        `The file ${quotedForTerminal(args.file)} was not converted.`,
        ...failure,
      ]),
    ),
    Result.flatMap((imported) =>
      Result.map(
        createdModel(
          workspace,
          args.target ?? besideAsYaml(args.file),
          imported.model,
          imported.divergences,
        ),
        (report): ImportResult => ({
          ...report,
          source: { file: args.file, format: imported.format },
          totals: totalsOf(imported.model),
          ...(writtenSaerskrivenYamlVersion(imported.model) === 3
            ? { movedToVersion3: true }
            : {}),
        }),
      ),
    ),
  );
}

/**
 * `file` under its own stem with the native extension, in its own folder,
 * and with `.saerskriven.yaml` where `.yaml` would name `file` itself, as a
 * TM-BOM or OTM file in YAML has it.
 */
export function besideAsYaml(file: string): string {
  const stem = file.replace(/\.[^./\\]*$/u, '');
  const beside = `${stem}.yaml`;
  return beside.toLowerCase() === file.toLowerCase()
    ? `${stem}.saerskriven.yaml`
    : beside;
}

type Converted = {
  readonly format: z.infer<typeof convertedFormatSchema>;
  readonly model: Model;
  readonly divergences: readonly Divergence[];
};

function converted(text: string): Result.Result<Converted, readonly string[]> {
  return Result.flatMap(
    Result.mapError(readOrImport(text), renderReadFailure),
    (read): Result.Result<Converted, readonly string[]> => {
      if (!('codec' in read)) {
        return Result.succeed(read);
      }
      return read.format === 'threat-dragon'
        ? Result.succeed({
            format: read.format,
            model: read.model,
            divergences: read.divergences,
          })
        : Result.fail([
            'It is a Saerskriven YAML file already, which needs no conversion: change it with saer_change.',
          ]);
    },
  );
}

/** The converted model as the lines its text result carries. */
export function renderImport(result: ImportResult): readonly string[] {
  return [
    `converted: ${escapedForTerminal(result.source.file)} (${result.source.format})`,
    `totals: ${countList(result.totals)}`,
    ...movedToVersion3Lines(result.movedToVersion3),
    ...renderWriteReport(result),
    ...(groupsAny(result.divergences)
      ? [
          `Each one: saer_report \`divergences\` with file ${quotedForTerminal(result.source.file)}.`,
        ]
      : []),
  ];
}
