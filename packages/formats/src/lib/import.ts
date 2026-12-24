import { recordIdAt, type Model } from '@saerskriven/model';
import { otmWireSchema, type OtmDocument } from '@saerskriven/wire-otm';
import { tmbomWireSchema, type TmbomDocument } from '@saerskriven/wire-tmbom';
import { Result } from 'effect';
import { parseWire, ReadFailure } from './codec.js';
import {
  noFormatClaimed,
  readOrElse,
  type DetectedRead,
  type DetectionFailure,
} from './detect.js';
import type { Divergence } from './divergence.js';
import { importFormatNamed, type ImportFormat } from './import-format.js';
import { mapOtm } from './otm-import.js';
import { parseYaml } from './parse-yaml.js';
import { mapTmbom } from './tmbom-import.js';
import { undeclaredDivergences } from './undeclared.js';

/** A converted model, with no source document kept for a later save. */
export type ImportResult = {
  readonly format: ImportFormat;
  readonly model: Model;
  readonly divergences: readonly Divergence[];
};

/**
 * A complete OTM or TM-BOM document as a native model, told apart by the
 * `otmVersion` or the `$schema` at the root.
 */
export function importModel(
  text: string,
): Result.Result<ImportResult, ReadFailure> {
  return Result.flatMap(parseYaml(text), (given) =>
    Result.flatMap(importFormatOf(given), (format) => convert(format, given)),
  );
}

/**
 * A text read by whichever codec claims it, as `readAnyFormat` reads
 * it, or converted as {@link importModel} converts it where no codec claims
 * it and its root names OTM or TM-BOM. Any other text no codec claims keeps
 * the detection failure, which names the codec formats tried.
 */
export function readOrImport(
  text: string,
): Result.Result<DetectedRead | ImportResult, ReadFailure | DetectionFailure> {
  return readOrElse<
    Result.Result<ImportResult, ReadFailure | DetectionFailure>
  >(text, (importable) =>
    importable === undefined
      ? noFormatClaimed()
      : convert(importable.format, importable.given),
  );
}

function importFormatOf(
  given: unknown,
): Result.Result<ImportFormat, ReadFailure> {
  const format = importFormatNamed(given);
  if (format !== undefined) {
    return Result.succeed(format);
  }
  return Result.fail(
    ReadFailure.InvalidWireDocument({
      issues: [
        {
          path: [],
          detail: { code: 'import-format-unnamed', parameters: releasesRead },
        },
      ],
    }),
  );
}

const schemaReleaseMark = '/blob/v';

const releasesRead = {
  otm: [otmWireSchema.shape.otmVersion.value],
  tmbom: tmbomWireSchema.options.map((option) =>
    releaseNamedBy(option.shape.$schema.value),
  ),
};

function releaseNamedBy(schemaUri: string): string {
  const start = schemaUri.indexOf(schemaReleaseMark) + schemaReleaseMark.length;
  return schemaUri.slice(start, schemaUri.indexOf('/', start));
}

function convert(
  format: ImportFormat,
  given: unknown,
): Result.Result<ImportResult, ReadFailure> {
  const parsed: Result.Result<OtmDocument | TmbomDocument, ReadFailure> =
    format === 'otm'
      ? parseWire(otmWireSchema, given)
      : parseWire(tmbomWireSchema, given);
  if (Result.isFailure(parsed)) {
    return Result.fail(parsed.failure);
  }
  const source = parsed.success;
  const mapped = 'otmVersion' in source ? mapOtm(source) : mapTmbom(source);
  if (mapped.context.failure !== undefined) {
    return Result.fail(mapped.context.failure);
  }
  if (mapped.context.issues.length > 0) {
    return Result.fail(
      ReadFailure.InvalidWireDocument({
        issues: mapped.context.issues.map((issue) => {
          const record = recordIdAt(given, issue.path);
          return record === undefined ? issue : { ...issue, record };
        }),
      }),
    );
  }
  const undeclared = undeclaredDivergences(
    given,
    source,
    mapped.context.reservePath,
  );
  if (mapped.context.failure !== undefined) {
    return Result.fail(mapped.context.failure);
  }
  return Result.map(mapped.model(), (model) => ({
    format,
    model,
    divergences: [...undeclared, ...mapped.context.divergences],
  }));
}
