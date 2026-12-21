import {
  escapedForTerminal,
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
import { divergenceOutputSchema } from './divergence-output.js';
import { pathReach } from './path-arguments.js';
import {
  createdModel,
  movedToVersion3Lines,
  readBoundPhrase,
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
  movedToVersion3: z
    .boolean()
    .describe(
      'Whether the converted model was written as Saerskriven YAML version 3, because it holds what version 2 cannot, such as an element on more than one diagram. A release that reads only versions 1 and 2 refuses the file whole.',
    ),
});

/** {@link importResultSchema} as the tool advertises it. */
export const importOutputSchema = importResultSchema.extend({
  divergences: z.array(divergenceOutputSchema),
});

export type ImportResult = z.infer<typeof importResultSchema>;

export const importDescription = [
  'Convert Open Threat Model (OTM), TM-BOM or Threat Dragon into a new native YAML model.',
  '`file` is the source, `target` must not exist and defaults to the source beside itself as .yaml (model.json to model.yaml, model.yaml to model.saerskriven.yaml). Conversion is one-way: edit the new model, never the source.',
  'Convert a Threat Dragon file before an edit it cannot keep: saer_edit refuses one, such as a link, a tag, an assumption, an accent or an element on two diagrams. A Threat Dragon conversion keeps the model as read, and reports what the file held beyond it.',
  'Every TM-BOM assumption applies to the model. TM-BOM threats without affected components also apply to the model. OTM threats without component or dataflow references attach to no element and do not apply to the model. Mitigations without threat links become model description prose.',
  'Writes YAML version 2 when possible, otherwise version 3, for example for shared elements. Older readers supporting only versions 1 and 2 refuse version 3. `movedToVersion3` reports a version 3 write.',
  'Review result divergences before relying on the conversion: undeclared keys, reduced values, mitigations kept as description prose and generated geometry.',
  `A converted model past ${readBoundPhrase}, is refused and not written, since the server could not open it again.`,
  'Saerskriven files need no conversion.',
].join(' ');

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
          movedToVersion3: writtenSaerskrivenYamlVersion(imported.model) === 3,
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
            'It is a Saerskriven YAML file already, which needs no conversion: edit it with saer_edit.',
          ]);
    },
  );
}

/** The converted model as the lines its text result carries. */
export function renderImport(result: ImportResult): readonly string[] {
  return [
    `converted: ${escapedForTerminal(result.source.file)} (${result.source.format})`,
    ...movedToVersion3Lines(result.movedToVersion3),
    ...renderWriteReport(result),
  ];
}
