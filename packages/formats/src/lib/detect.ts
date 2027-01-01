import { isEmptyName, issueFloodCode, type Model } from '@saerskriven/model';
import type { saerskrivenYamlV3WireSchema } from '@saerskriven/wire-saerskriven-yaml-v3';
import { threatDragonWireSchema } from '@saerskriven/wire-threat-dragon';
import { Data, Result } from 'effect';
import { z } from 'zod';
import {
  featuresLostBy,
  featuresNotKept,
  losesFeature,
  type FormatCapabilities,
  type ModelFeature,
} from './capabilities.js';
import {
  ReadFailure,
  type Codec,
  type ReadResult,
  type WriteResult,
} from './codec.js';
import type { Divergence, DivergenceSubject } from './divergence.js';
import {
  importFormatNamed,
  namesTmbom,
  type ImportFormat,
} from './import-format.js';
import type { WireIssueDetail } from './import-issue-detail.js';
import { jsonFault } from './json-fault.js';
import { holdsConflict } from './merge-conflict.js';
import { parseYaml } from './parse-yaml.js';
import type { SaerskrivenYamlRead } from './saerskriven-yaml-read.js';
import { saerskrivenYamlCodec } from './saerskriven-yaml.js';
import { threatDragonCodec } from './threat-dragon.js';

/** The formats {@link readAnyFormat} tries, as a caller prints them. */
export const formatNameSchema = z.enum(['threat-dragon', 'saerskriven-yaml']);

/** One registered format, named. */
export type FormatName = z.infer<typeof formatNameSchema>;

/**
 * A read and the codec that answered it, one member per registered codec.
 * Narrowing on `format` pairs `source` with its own codec, so
 * `codec.write(model, source)` type-checks without an assertion, and gives a
 * native read its `statedVersion`.
 */
export type DetectedRead =
  | Answer<'threat-dragon', typeof threatDragonWireSchema>
  | Answer<
      'saerskriven-yaml',
      typeof saerskrivenYamlV3WireSchema,
      SaerskrivenYamlRead
    >;

/**
 * A format paired with the wire document a later write merges onto, for a
 * caller that keeps the pairing past the read that produced it, and with no
 * document where the write projects the model instead. Narrowing on `format`
 * pairs `document` with its own codec, as {@link DetectedRead} does.
 */
export type RetainedSource =
  | Retained<'threat-dragon', typeof threatDragonWireSchema>
  | Retained<'saerskriven-yaml', typeof saerskrivenYamlV3WireSchema>;

/**
 * No registered codec claimed the text. `tried` names every format offered
 * it, in order, and no codec's issues are carried, since a codec that did not
 * claim was describing a document nobody wrote. `importable` is the format
 * the document's root names where an import converts it.
 */
export type DetectionFailure = Data.TaggedEnum<{
  NoFormatClaimed: {
    readonly tried: readonly FormatName[];
    readonly importable?: ImportFormat;
  };
}>;

/** Constructors and matchers for {@link DetectionFailure}. */
export const DetectionFailure = Data.taggedEnum<DetectionFailure>();

/**
 * A text read by whichever registered codec claims it, the file name never
 * consulted. The codecs are tried by reading, Threat Dragon first because a
 * YAML text stops the JSON parser at its first character, where the reverse
 * order would run the YAML parser over every Threat Dragon file.
 *
 * A codec claims a text when its read succeeds, when the model refuses the
 * mapping, or when its wire schema refuses the document below the root keys
 * that name the format. It declines malformed syntax, which is then reported
 * with its line where the text holds a key that names a format read here or by
 * an import. It declines a refusal at or above a naming key, so a file that
 * lost `summary` whole is no format's, while one that lost `summary.title` is
 * a broken Threat Dragon file. Two root issues are claimed all the same: a
 * flood of more issues than the wire schema could gather, since the schema
 * found them by walking into the document, and a wire parse that threw, so the
 * schema's defect and its reason reach the reader in place of a claim by
 * nobody. A claimed failure is returned as that codec's own, and an
 * `ExceededReadLimit` stops detection outright, since the next codec would pay
 * the same cost. The native codec claims a `LaterFormatVersion`, so a file a
 * later release wrote says so. A Threat Dragon file of a major above 2, and a
 * text whose `formatVersion` is missing or is not a whole number above 0, are
 * claimed by nobody.
 */
export function readAnyFormat(
  text: string,
): Result.Result<DetectedRead, ReadFailure | DetectionFailure> {
  return readOrElse(text, (importable) => noFormatClaimed(importable?.format));
}

/** The failure of a text no codec claims, with the import format it names. */
export function noFormatClaimed(
  importable?: ImportFormat,
): Result.Result<never, DetectionFailure> {
  return Result.fail(
    DetectionFailure.NoFormatClaimed({
      tried: registry.map((entry) => entry.format),
      ...(importable === undefined ? {} : { importable }),
    }),
  );
}

/** A parsed document whose root names an import format, and that format. */
export type Importable = {
  readonly format: ImportFormat;
  readonly given: unknown;
};

/**
 * A text read as {@link readAnyFormat} reads it, or what `unclaimed` makes of
 * a text no codec claims, handed the document already parsed where its root
 * names an import format.
 */
export function readOrElse<Other>(
  text: string,
  unclaimed: (importable: Importable | undefined) => Other,
): Result.Result<DetectedRead, ReadFailure> | Other {
  for (const entry of registry) {
    const answer = entry.read(text);
    if (answer !== undefined) {
      return answer;
    }
  }
  const parsed = parseYaml(text);
  const given = Result.isSuccess(parsed) ? parsed.success : undefined;
  const format = importFormatNamed(given);
  if (
    format !== undefined &&
    !(openingObject.test(text) && holdsConflict(text))
  ) {
    return unclaimed({ format, given });
  }
  const broken = brokenSyntax(text, parsed);
  return broken === undefined ? unclaimed(undefined) : Result.fail(broken);
}

const openingObject = /^\uFEFF?\s*(?:<{7} [^\n]*\n\s*)?\{/u;

const namingMember = /(["'])(?:formatVersion|otmVersion|summary|detail)\1\s*:/u;

const namingLine = /^\uFEFF?(["']?)(?:formatVersion|otmVersion)\1[ \t]*:/mu;

const schemaMember =
  /(?:^\uFEFF?[ \t]*|[{,]\s*)(["']?)\$schema\1[ \t]*:\s*["']?([^\s"',}]+)/mu;

function namesAFormat(text: string, key: RegExp): boolean {
  const schema = schemaMember.exec(text)?.at(2);
  return key.test(text) || (schema !== undefined && namesTmbom(schema));
}

function brokenSyntax(
  text: string,
  parsed: Result.Result<unknown, ReadFailure>,
): ReadFailure | undefined {
  const failure = Result.isFailure(parsed) ? parsed.failure : undefined;
  if (failure !== undefined && !ReadFailure.$is('MalformedText')(failure)) {
    return failure;
  }
  if (openingObject.test(text)) {
    return namesAFormat(text, namingMember)
      ? (jsonFault(text) ?? failure)
      : undefined;
  }
  return namesAFormat(text, namingLine) ? failure : undefined;
}

/**
 * What a read retains for a later write: its format and the document it
 * produced, without the model or the codec, so a caller may keep it past the
 * read, store it, or send it between sessions.
 */
export function retainedSource(read: DetectedRead): RetainedSource {
  switch (read.format) {
    case 'threat-dragon':
      return { format: read.format, document: read.source };
    case 'saerskriven-yaml':
      return { format: read.format, document: read.source };
    default:
      return unretained(read);
  }
}

/**
 * `model` through the codec registered for the source's format, merged onto
 * the document retained with it, or projected into the format's canonical
 * form where the source retained none. The branches narrow the source so each
 * codec receives its own format's document, and a format no branch names
 * reaches a fallback that takes `never`, so adding one stops compiling here.
 */
export function writeThrough(
  model: Model,
  source: RetainedSource,
): WriteResult {
  switch (source.format) {
    case 'threat-dragon':
      return threatDragonCodec.write(model, source.document);
    case 'saerskriven-yaml':
      return saerskrivenYamlCodec.write(model, source.document);
    default:
      return unwritten(source);
  }
}

/**
 * Whether writing a model back onto the document a read of `format` retained
 * keeps `divergence`, which that read reported: a value the read `narrowed`
 * where the format's codec {@link Codec.keepsNarrowed keeps one}, and never a
 * key it left `undeclared`.
 */
export function keptByWriteBack(
  format: FormatName,
  divergence: Divergence,
): boolean {
  return divergence.reason === 'narrowed' && narrowedKept[format];
}

/**
 * What a write in `format` keeps of each feature of the model, as the
 * format's codec declares it.
 */
export function capabilitiesOf(format: FormatName): FormatCapabilities {
  return writtenCapabilities[format];
}

/**
 * The features an edit from `before` to `after` makes a write through
 * `source` lose that writing `before` did not, in the table's order: what
 * the edit made the model hold that the source's format does not keep as
 * designed. Each loss is compared as an instance, not as a feature: a
 * divergence about a subject, and about the element, diagram or threat it
 * names, that writing `before` did not report, or that counts more or names
 * more diagrams than it did there, is new, a diagram being known by its id
 * so that renaming one loses nothing new. So a file that already loses a
 * feature somewhere still refuses an edit that loses it somewhere else. A
 * format that keeps everything answers none without writing. A mitigation
 * whose status the edit left as it was does not count as losing its status,
 * since a format that derives a mitigation's status from its threat's, as
 * Threat Dragon does, moves it with any change of that threat's status. Nor
 * does a loss that the edit's removals alone make: where the edit only took
 * from a record that writing `before` already lost something of, holding
 * fewer of a list's members or clearing a flag, a loss that a write of
 * `before` with just those records taken from reports as well is no new
 * loss, so a detach that leaves a threat held on a trust boundary with no
 * other place, and the mitigation that goes unwritten with it, adds nothing
 * the file kept. A loss that needs any other part of the edit, such as
 * placing that record on another diagram, still counts.
 */
export function featuresLostByEdit(
  source: RetainedSource,
  before: Model,
  after: Model,
): readonly ModelFeature[] {
  const capabilities = capabilitiesOf(source.format);
  if (featuresNotKept(capabilities).length === 0) {
    return [];
  }
  const wroteBefore = writeThrough(before, source);
  const held = heldLosses(wroteBefore.divergences, diagramIds(before));
  const statuses = new Map<string, string>(
    before.mitigations.map(({ id, status }) => [id, status]),
  );
  const statusMoved = ({ subject, detail }: Divergence): boolean =>
    detail.code !== 'mitigation-status-dropped' ||
    subject.kind !== 'mitigation' ||
    after.mitigations.find(({ id }) => id === subject.id)?.status !==
      statuses.get(subject.id);
  const lostBefore = new Map(
    wroteBefore.divergences
      .filter((divergence) => losesFeature(capabilities, divergence))
      .flatMap(({ subject }) =>
        subject.kind === 'model'
          ? []
          : [[subjectKey(subject), subject] as const],
      ),
  );
  const taken = new Set(
    [...lostBefore].flatMap(([key, subject]) =>
      takenFrom(recordOf(after, subject), recordOf(before, subject))
        ? [key]
        : [],
    ),
  );
  const takenAlone = withTaken(before, after, taken);
  const heldTakenAlone =
    taken.size === 0
      ? held
      : heldLosses(
          writeThrough(takenAlone, source).divergences,
          diagramIds(takenAlone),
        );
  const ids = diagramIds(after);
  const made = writeThrough(after, source).divergences.filter((divergence) => {
    const loss = lossOf(divergence, ids);
    return (
      isNewLoss(loss, held) &&
      isNewLoss(loss, heldTakenAlone) &&
      statusMoved(divergence)
    );
  });
  return featuresLostBy(capabilities, made);
}

function subjectKey(subject: RecordSubject): string {
  return `${subject.kind} ${subject.id}`;
}

type RecordSubject = Exclude<DivergenceSubject, { readonly kind: 'model' }>;

function recordOf(model: Model, subject: RecordSubject): unknown {
  const records: readonly { readonly id: string }[] = {
    diagram: model.diagrams,
    element: model.elements,
    threat: model.threats,
    mitigation: model.mitigations,
    assumption: model.assumptions,
  }[subject.kind];
  return records.find(({ id }) => id === subject.id);
}

function withTaken(
  before: Model,
  after: Model,
  taken: ReadonlySet<string>,
): Model {
  const pick = <Item extends { readonly id: string }>(
    kind: RecordSubject['kind'],
    records: readonly Item[],
    changed: readonly Item[],
  ): Item[] =>
    records.map((record) =>
      taken.has(`${kind} ${record.id}`)
        ? (changed.find(({ id }) => id === record.id) ?? record)
        : record,
    );
  return {
    ...before,
    diagrams: pick('diagram', before.diagrams, after.diagrams),
    elements: pick('element', before.elements, after.elements),
    threats: pick('threat', before.threats, after.threats),
    mitigations: pick('mitigation', before.mitigations, after.mitigations),
    assumptions: pick('assumption', before.assumptions, after.assumptions),
  };
}

function takenFrom(after: unknown, before: unknown): boolean {
  return (
    JSON.stringify(after) !== JSON.stringify(before) && takesOnly(after, before)
  );
}

function takesOnly(after: unknown, before: unknown): boolean {
  if (after === undefined || before === undefined) {
    return false;
  }
  if (Array.isArray(after) && Array.isArray(before)) {
    const held = new Set(before.map((member) => JSON.stringify(member)));
    return after.every((member) => held.has(JSON.stringify(member)));
  }
  if (isRecord(after) && isRecord(before)) {
    return Object.entries(after).every(
      ([key, value]) =>
        value === undefined ||
        JSON.stringify(value) === JSON.stringify(before[key]) ||
        (value === false && before[key] === true) ||
        (Array.isArray(value) && takesOnly(value, before[key])),
    );
  }
  return JSON.stringify(after) === JSON.stringify(before);
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type Loss = {
  readonly key: string;
  readonly count: number;
  readonly members: readonly string[];
};

type HeldLoss = {
  readonly count: number;
  readonly members: ReadonlySet<string>;
};

type DiagramIds = ReadonlyMap<string, string>;

const instanceParameters: ReadonlySet<string> = new Set([
  'element',
  'diagram',
  'threat',
  'kind',
]);

const diagramParameters: ReadonlySet<string> = new Set(['diagram', 'diagrams']);

function diagramIds(model: Model): DiagramIds {
  const ids = new Map<string, string>();
  for (const { id, title } of model.diagrams) {
    const name = isEmptyName(title) ? id : title;
    const known = ids.get(name);
    ids.set(name, known === undefined ? id : `${known} ${id}`);
  }
  return ids;
}

function lossOf({ subject, detail }: Divergence, ids: DiagramIds): Loss {
  const parameters = parametersOf(detail).map(
    ([name, value]) =>
      [
        name,
        diagramParameters.has(name) ? diagramsNamed(value, ids) : value,
      ] as const,
  );
  return {
    key: JSON.stringify([
      subject.kind,
      subject.kind === 'model' ? '' : subject.id,
      detail.code,
      parameters
        .filter(([name]) => instanceParameters.has(name))
        .map(([name, value]) => [name, typeof value === 'string' ? value : '']),
    ]),
    count: parameters.reduce(
      (count, [name, value]) =>
        name === 'count' && typeof value === 'number' ? value : count,
      0,
    ),
    members: parameters.flatMap(([, value]) =>
      Array.isArray(value)
        ? value.filter((member): member is string => typeof member === 'string')
        : [],
    ),
  };
}

function diagramsNamed(value: unknown, ids: DiagramIds): unknown {
  if (typeof value === 'string') {
    return ids.get(value) ?? value;
  }
  return Array.isArray(value)
    ? value.map((name: unknown) =>
        typeof name === 'string' ? (ids.get(name) ?? name) : name,
      )
    : value;
}

function heldLosses(
  divergences: readonly Divergence[],
  ids: DiagramIds,
): ReadonlyMap<string, HeldLoss> {
  const held = new Map<string, HeldLoss>();
  for (const divergence of divergences) {
    const { key, count, members } = lossOf(divergence, ids);
    const known = held.get(key);
    held.set(key, {
      count: Math.max(known?.count ?? 0, count),
      members: new Set([...(known?.members ?? []), ...members]),
    });
  }
  return held;
}

function isNewLoss(loss: Loss, held: ReadonlyMap<string, HeldLoss>): boolean {
  const known = held.get(loss.key);
  return (
    known === undefined ||
    loss.count > known.count ||
    loss.members.some((member) => !known.members.has(member))
  );
}

function parametersOf(
  detail: Divergence['detail'],
): readonly (readonly [string, unknown])[] {
  return 'parameters' in detail ? Object.entries(detail.parameters) : [];
}

const writtenCapabilities = {
  'threat-dragon': threatDragonCodec.capabilities,
  'saerskriven-yaml': saerskrivenYamlCodec.capabilities,
} as const satisfies Record<FormatName, FormatCapabilities>;

const narrowedKept = {
  'threat-dragon': threatDragonCodec.keepsNarrowed,
  'saerskriven-yaml': saerskrivenYamlCodec.keepsNarrowed,
} as const satisfies Record<FormatName, boolean>;

/**
 * Whether `divergence` names what this version cannot read, which a later
 * release may have written: a key the wire schema does not declare, or an
 * accent value the model has no key for. A write back keeps neither.
 */
export function unreadByThisVersion(divergence: Divergence): boolean {
  return (
    divergence.detail.code === 'key-undeclared' ||
    divergence.detail.code === 'accent-unknown'
  );
}

type DiscriminatorPath = readonly string[];

type Verdict = 'bounded' | 'claimed' | 'declined';

type Answer<
  Name extends FormatName,
  WireSchema extends z.ZodType<object>,
  Read extends ReadResult<WireSchema> = ReadResult<WireSchema>,
> = Read & {
  readonly format: Name;
  readonly codec: Codec<WireSchema>;
};

type Retained<Name extends FormatName, WireSchema extends z.ZodType<object>> = {
  readonly format: Name;
  readonly document?: z.infer<WireSchema> | undefined;
};

function unretained(_read: never): RetainedSource {
  return { format: 'saerskriven-yaml' };
}

function unwritten(_source: never): WriteResult {
  return { output: '', divergences: [] };
}

const threatDragonDiscriminators: readonly DiscriminatorPath[] = [
  ['version'],
  ['summary'],
  ['detail'],
];

const saerskrivenYamlDiscriminators: readonly DiscriminatorPath[] = [
  ['formatVersion'],
];

type Attempt = {
  readonly format: FormatName;
  readonly read: (
    text: string,
  ) => Result.Result<DetectedRead, ReadFailure> | undefined;
};

const registry: readonly Attempt[] = [
  attempt('threat-dragon', threatDragonCodec, threatDragonDiscriminators),
  attempt(
    'saerskriven-yaml',
    saerskrivenYamlCodec,
    saerskrivenYamlDiscriminators,
  ),
];

function attempt<
  Name extends FormatName,
  WireSchema extends z.ZodType<object>,
  Read extends ReadResult<WireSchema>,
>(
  format: Name,
  codec: Codec<WireSchema, Read>,
  discriminators: readonly DiscriminatorPath[],
) {
  return {
    format,
    read: (text: string) => {
      const reading = codec.read(text);
      if (Result.isSuccess(reading)) {
        return Result.succeed({ format, codec, ...reading.success });
      }
      return verdictOn(reading.failure, discriminators) === 'declined'
        ? undefined
        : Result.fail(reading.failure);
    },
  };
}

const stoppedParseCodes: ReadonlySet<WireIssueDetail['code']> = new Set([
  issueFloodCode,
  'schema-threw',
]);

function verdictOn(
  failure: ReadFailure,
  discriminators: readonly DiscriminatorPath[],
): Verdict {
  return ReadFailure.$match(failure, {
    ExceededReadLimit: (): Verdict => 'bounded',
    MalformedText: (): Verdict => 'declined',
    LaterFormatVersion: (): Verdict => 'claimed',
    InvalidWireDocument: ({ issues }): Verdict =>
      issues.some((issue) => stoppedParseCodes.has(issue.detail.code)) ||
      !issues.some((issue) =>
        discriminators.some((discriminator) =>
          atOrAbove(issue.path, discriminator),
        ),
      )
        ? 'claimed'
        : 'declined',
    InvalidModel: (): Verdict => 'claimed',
  });
}

function atOrAbove(
  issue: readonly (string | number)[],
  discriminator: DiscriminatorPath,
): boolean {
  return (
    issue.length <= discriminator.length &&
    issue.every((segment, index) => segment === discriminator[index])
  );
}
