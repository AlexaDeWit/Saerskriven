import {
  boundedParse,
  parseDrawnModel,
  parseModel,
  schemaFailureIssues,
  type Model,
  type ParseIssue,
  type RelationshipScope,
  type SchemaParser,
} from '@saerskriven/model';
import { Data, Result } from 'effect';
import type { z } from 'zod';
import type { FormatCapabilities } from './capabilities.js';
import type { Divergence } from './divergence.js';
import {
  importIssueDetailSchema,
  type WireIssue,
} from './import-issue-detail.js';
import type { ReadLimit } from './read-limits.js';

/**
 * A file format, read and written.
 *
 * The type parameter is the format's own zod schema, `wire` carries it, and
 * `write` accepts only a document that schema describes. The types do not
 * check what a wire schema owes this contract: it declares everything its
 * format carries, the parts Saerskriven does not model included, since a
 * merge leaves only a declared key untouched. It drops what it does not
 * declare, which `read` reports as `undeclared`. It neither transforms nor
 * coerces a value it round-trips.
 *
 * `write` given a source document merges onto it, and given none projects
 * the model into the format's canonical form. A merge of an unedited model
 * onto the document it was read from reports nothing the model or an edit
 * caused, though a codec may still report its own decision, such as the
 * release it stamps. The type pairs a document with its format rather than
 * with a file, so merging onto a document some other read produced is the
 * caller's mistake to avoid.
 *
 * `write` returns no `Result`: what the format cannot hold is a divergence
 * rather than a failure, so a caller asking what a save would cost calls
 * `write` and discards the output.
 *
 * `capabilities` declares what a write keeps of each feature of the model,
 * and which divergences it reports for each it does not keep as designed. It
 * is required, so no format is written before it declares what it keeps, and
 * a spec checks it against what `write` reports and against the table in
 * [what each format keeps](../../../../docs/formats.md).
 *
 * `keepsNarrowed` says whether a `write` onto the document `read` returned
 * leaves what that read reported as `narrowed` as the file stated it, so the
 * same read reports it again. What it reported as `undeclared` is gone from
 * that document either way. `Read` is what a read returns, for a codec whose
 * read reports more than {@link ReadResult} holds.
 */
export interface Codec<
  WireSchema extends z.ZodType<object>,
  Read extends ReadResult<WireSchema> = ReadResult<WireSchema>,
> {
  readonly wire: WireSchema;
  readonly capabilities: FormatCapabilities;
  readonly keepsNarrowed: boolean;
  read(text: string): Result.Result<Read, ReadFailure>;
  write(model: Model, source?: z.infer<WireSchema>): WriteResult;
}

/**
 * What a read produced. `source` is the wire document, returned so a later
 * write can merge onto it and keep what the model does not describe.
 * `divergences` holds both the keys the schema dropped (`undeclared`) and the
 * values the model holds less exactly than the file stated (`narrowed`).
 */
export type ReadResult<WireSchema extends z.ZodType<object>> = {
  readonly model: Model;
  readonly source: z.infer<WireSchema>;
  readonly divergences: readonly Divergence[];
};

/**
 * What a write produced: the output text, and where it does not correspond to
 * the model or to the source it was merged onto.
 */
export type WriteResult = {
  readonly output: string;
  readonly divergences: readonly Divergence[];
};

/**
 * Why a codec refused a text, in the order a read reaches each stop.
 * `ExceededReadLimit` names the bound and what the read measured before it
 * stopped. `MalformedText` carries the parser's message, since no path into
 * a document exists yet, and the line of the first merge conflict marker where
 * the text holds one. `LaterFormatVersion` is a format version above every
 * one this release reads, which a later release wrote: it carries the version
 * the file states and the versions this release reads, in order.
 * `InvalidWireDocument` has paths into the wire document, with an import's own
 * codes beside the parse issue codes, and `InvalidModel` paths into the model
 * a read mapped the file to, as the file holds it: where the file's diagrams
 * own their elements, an element is pathed under the diagram holding it.
 */
export type ReadFailure = Data.TaggedEnum<{
  ExceededReadLimit: {
    readonly limit: ReadLimit;
    readonly bound: number;
    readonly observed: number;
  };
  MalformedText: { readonly message: string; readonly conflict?: number };
  LaterFormatVersion: {
    readonly stated: number;
    readonly read: readonly number[];
  };
  InvalidWireDocument: { readonly issues: readonly WireIssue[] };
  InvalidModel: { readonly issues: readonly ParseIssue[] };
}>;

/** Constructors and matchers for {@link ReadFailure}. */
export const ReadFailure = Data.taggedEnum<ReadFailure>();

/**
 * A parsed value as its wire document, or the schema's refusal as
 * `InvalidWireDocument`, a flood of issues or a throw as one root issue. A
 * wire schema that names an import code for its own refusal keeps it.
 */
export function parseWire<Wire>(
  schema: SchemaParser<Wire>,
  given: unknown,
): Result.Result<Wire, ReadFailure> {
  return Result.mapError(
    boundedParse(schema, given, importIssueDetailSchema),
    (failure) =>
      ReadFailure.InvalidWireDocument({ issues: schemaFailureIssues(failure) }),
  );
}

/**
 * A mapped model input whose diagrams own their elements through
 * `parseDrawnModel`, its relationship lists resolving within `scope`, refused
 * as `InvalidModel`.
 */
export function modelFrom(
  input: unknown,
  scope: RelationshipScope,
): Result.Result<Model, ReadFailure> {
  return Result.mapError(parseDrawnModel(input, scope), (failure) =>
    ReadFailure.InvalidModel({ issues: failure.issues }),
  );
}

/**
 * A mapped model input that holds each element once at its root and its
 * placements on the diagrams, through `parseModel`, refused as
 * `InvalidModel`. Such an input can place one element on several diagrams,
 * so its relationship lists resolve anywhere in the model.
 */
export function placedModelFrom(
  input: unknown,
): Result.Result<Model, ReadFailure> {
  return Result.mapError(parseModel(input), (failure) =>
    ReadFailure.InvalidModel({ issues: failure.issues }),
  );
}
