import { quotedForTerminal } from '@saerskriven/formats';
import {
  acceptedTextSchema,
  accentSchema,
  assumptionIdSchema,
  assumptionStatusSchema,
  diagramIdSchema,
  elementIdSchema,
  elementKindSchema,
  mitigationIdSchema,
  mitigationStatusSchema,
  modelMetadataChangeSchema,
  severitySchema,
  threatCategorySchema,
  threatIdSchema,
  threatStatusSchema,
  type Model,
  type ThreatCategory,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import {
  addedElementSchema,
  linksField,
  placementEditSchema,
  tagsField,
} from './element-edits.js';
import { modelEditSchema, type EditStep, type ModelEdit } from './edits.js';
import { EditFailure } from './operation-failure.js';
import { compacted } from './published-schema.js';

/** The records a `put` writes and a `remove` deletes. */
export const recordKinds = [
  'element',
  'threat',
  'mitigation',
  'assumption',
  'diagram',
  'metadata',
] as const;

/** A record a `put` writes. */
export type RecordKind = (typeof recordKinds)[number];

/**
 * The edits of the drawing and of the element structure that keep their own
 * op: what a record's fields do not hold.
 */
export const drawingOps = [
  'place_element',
  'unplace_element',
  'merge_elements',
  'move_element',
  'resize_element',
  'set_boundary_shape',
  'set_accent',
  'set_flow_waypoints',
  'set_flow_direction',
  'reconnect_flow',
  'set_flow_end_position',
  'reverse_flow',
  'route_flows',
  'lay_out_diagram',
  'add_relationship',
  'remove_relationship',
] as const satisfies readonly ModelEdit['op'][];

type DrawingOp = (typeof drawingOps)[number];

/** Every op a change takes. */
export const changeOps = ['put', 'remove', ...drawingOps] as const;

const categoriesOf: ReadonlyMap<string, readonly string[]> = new Map(
  threatCategorySchema.options.flatMap(({ shape }) =>
    'options' in shape.category
      ? [[shape.methodology.value, shape.category.options] as const]
      : [],
  ),
);

const methodologies = [...categoriesOf.keys()];

/**
 * A threat category as a result names it, `methodology/category`, read
 * into the model's category: a known methodology's enumerated set, and any
 * other methodology as a custom one.
 */
export const categoryTextSchema = z
  .string()
  .describe(
    `The methodology and the category joined by a slash, as a result names it: \`STRIDE/\` with ${(categoriesOf.get('STRIDE') ?? []).join(', ')}; ${methodologies
      .filter((name) => name !== 'STRIDE')
      .map((name) => `\`${name}/...\``)
      .join(
        ', ',
      )}, where a wrong category is refused with the right ones; or any other methodology for a custom one, such as \`OWASP LLM Top 10/Prompt injection\`.`,
  )
  .transform((text, ctx): ThreatCategory => {
    const slash = text.indexOf('/');
    const written = slash < 0 ? '' : text.slice(0, slash).trim();
    const methodology =
      methodologies.find(
        (name) => name.toLowerCase() === written.toLowerCase(),
      ) ?? written;
    const category = slash < 0 ? '' : text.slice(slash + 1).trim();
    const read = threatCategorySchema.safeParse(
      methodologies.includes(methodology)
        ? { methodology, category }
        : { methodology: 'custom', methodologyName: methodology, category },
    );
    if (read.success) {
      return read.data;
    }
    ctx.addIssue({
      code: 'custom',
      message: methodologies.includes(methodology)
        ? `${methodology} has no category ${JSON.stringify(category)}. It has ${(categoriesOf.get(methodology) ?? []).join(', ')}.`
        : 'Write the category as methodology/category, both named.',
    });
    return z.NEVER;
  });

const appendedSchema = z
  .looseObject({ append: acceptedTextSchema.min(1) })
  .refine((part) => Object.keys(part).length === 1);

const replacedSchema = z
  .looseObject({
    replace: acceptedTextSchema.min(1),
    with: acceptedTextSchema,
  })
  .refine((part) => Object.keys(part).length === 2);

const proseSchema = z.union(
  [acceptedTextSchema, appendedSchema, replacedSchema],
  { error: 'Expected a text, `{append}` or `{replace, with}`.' },
);

const putBase = z.object({ op: z.literal('put') });

const putThreatSchema = putBase.extend({
  record: z.literal('threat'),
  id: threatIdSchema,
  title: acceptedTextSchema.optional(),
  category: categoryTextSchema.optional(),
  severity: severitySchema.optional(),
  status: threatStatusSchema.optional(),
  description: proseSchema.optional(),
  elements: z.array(elementIdSchema).optional(),
  appliesToModel: z.boolean().optional(),
  links: linksField.optional(),
  tags: tagsField,
});

const putMitigationSchema = putBase.extend({
  record: z.literal('mitigation'),
  id: mitigationIdSchema,
  title: acceptedTextSchema.optional(),
  prose: proseSchema.optional(),
  status: mitigationStatusSchema.optional(),
  threats: z.array(threatIdSchema).optional(),
  links: linksField.optional(),
});

const putAssumptionSchema = putBase.extend({
  record: z.literal('assumption'),
  id: assumptionIdSchema,
  prose: proseSchema.optional(),
  status: assumptionStatusSchema.optional(),
  threats: z.array(threatIdSchema).optional(),
  elements: z.array(elementIdSchema).optional(),
  appliesToModel: z.boolean().optional(),
  links: linksField.optional(),
});

const putDiagramSchema = putBase.extend({
  record: z.literal('diagram'),
  id: diagramIdSchema,
  title: acceptedTextSchema,
});

const putMetadataSchema = putBase
  .extend({ record: z.literal('metadata') })
  .extend(modelMetadataChangeSchema.shape)
  .extend({ description: proseSchema.optional() });

const elementFieldEntries: readonly (readonly [string, z.ZodType])[] =
  addedElementSchema.options
    .flatMap((option) => Object.entries(option.shape))
    .filter(([name]) => name !== 'kind' && name !== 'id');

/** A field of a new element as a patch reads it: optional, with no default to reset it. */
function patchField(schema: z.ZodType): z.ZodType {
  return z.optional(schema instanceof z.ZodDefault ? schema.unwrap() : schema);
}

const elementFields: Record<string, z.ZodType> = Object.fromEntries(
  elementFieldEntries
    .filter(
      ([name], at) =>
        elementFieldEntries.findIndex(([other]) => other === name) === at,
    )
    .map(([name, schema]) => [name, patchField(schema)]),
);

const putElementBaseSchema = z.object({
  op: z.literal('put'),
  record: z.literal('element'),
  id: elementIdSchema,
  kind: elementKindSchema.optional(),
  diagram: diagramIdSchema
    .optional()
    .describe(
      'A new element: the diagram it joins. A held one on several diagrams: the drawing its `accent`, `shape` or `waypoints` change.',
    ),
  accent: z.union([accentSchema, z.literal('none')]).optional(),
  unset: z
    .array(z.string())
    .optional()
    .describe(
      "A held element's security facts or relationship lists to clear back to not recorded.",
    ),
});

const putElementKeys = putElementBaseSchema.shape;

/** The fields each element kind takes, beside those every put of an element takes. */
const kindFields: ReadonlyMap<string, ReadonlySet<string>> = new Map(
  addedElementSchema.options.map((option) => [
    option.shape.kind.value,
    new Set(Object.keys(option.shape)),
  ]),
);

/**
 * An element put as the call reads it: the fields every element kind takes,
 * each optional, which the model edit it expands to checks against the kind.
 */
const putElementFieldsSchema = putElementBaseSchema
  .extend(elementFields)
  .extend({
    description: proseSchema.optional(),
    reasonOutOfScope: proseSchema.optional(),
    text: proseSchema.optional(),
  })
  .extend(putElementKeys);

/**
 * {@link putElementFieldsSchema}, typed by the fields every kind shares. The
 * rest are kept as read, since which apply depends on the kind.
 */
const putElementSchema = putElementFieldsSchema.pipe(
  z.looseObject(putElementKeys),
);

const putSchemas = {
  element: putElementFieldsSchema,
  threat: putThreatSchema,
  mitigation: putMitigationSchema,
  assumption: putAssumptionSchema,
  diagram: putDiagramSchema,
  metadata: putMetadataSchema,
} as const satisfies Record<RecordKind, z.ZodType>;

const removeSchema = z.object({
  op: z.literal('remove'),
  record: z.enum(recordKinds.filter((kind) => kind !== 'metadata')),
  id: z.string().min(1),
});

const oneOrSeveral = z.union(
  [elementIdSchema, z.array(elementIdSchema).min(1)],
  { error: 'Expected an element id, or a list of one or more.' },
);

const placeSchema = placementEditSchema
  .extend({ op: z.literal('place_element'), element: oneOrSeveral })
  .refine(
    ({ element, placement }) =>
      !Array.isArray(element) || placement === undefined,
    {
      path: ['placement'],
      message:
        'One placement does not fit a list of elements. Leave it out, or place each in a change of its own.',
    },
  );

const unplaceSchema = placementEditSchema
  .pick({ diagram: true })
  .extend({ op: z.literal('unplace_element'), element: oneOrSeveral });

const drawingSchemas: ReadonlyMap<string, z.ZodType> = new Map([
  ...modelEditSchema.options
    .filter((option) =>
      (drawingOps as readonly string[]).includes(option.shape.op.value),
    )
    .map((option): [string, z.ZodType] => [option.shape.op.value, option]),
  ['place_element', placeSchema],
  ['unplace_element', unplaceSchema],
]);

/** The schema of a drawing op, which every drawing op has. */
function drawingSchema(op: DrawingOp): z.ZodType {
  return drawingSchemas.get(op) ?? z.never();
}

function isRecordKind(topic: string): topic is RecordKind {
  return (recordKinds as readonly string[]).includes(topic);
}

type PutThreat = z.output<typeof putThreatSchema>;
type PutMitigation = z.output<typeof putMitigationSchema>;
type PutAssumption = z.output<typeof putAssumptionSchema>;
type PutElement = z.output<typeof putElementSchema>;

/** One change of a batch, read. */
export type Change =
  | PutThreat
  | PutMitigation
  | PutAssumption
  | PutElement
  | z.output<typeof putDiagramSchema>
  | z.output<typeof putMetadataSchema>
  | z.output<typeof removeSchema>
  | z.output<typeof placeSchema>
  | z.output<typeof unplaceSchema>
  | ModelEdit;

/**
 * A change as `tools/list` advertises it: its op, and the record a `put` or
 * a `remove` names. Every other field is read by the full schema of that op
 * when the call runs, which `saer_change_help` gives an agent on demand, so
 * the item keeps the fields it does not name rather than dropping them.
 */
export const advertisedChangeSchema = z.looseObject({
  op: z.enum(changeOps),
  record: z.enum(recordKinds).optional(),
});

/**
 * The topics `saer_change_help` answers: a record a `put` writes, `remove`,
 * and each drawing op.
 */
export const helpTopics = [...recordKinds, 'remove', ...drawingOps] as const;

/** A topic `saer_change_help` answers. */
export type HelpTopic = (typeof helpTopics)[number];

/**
 * The element kinds that take a field, for each field of a put of an element
 * that some kind does not take.
 */
export const kindsTaking: ReadonlyMap<string, readonly string[]> = new Map(
  Object.keys(elementFields)
    .map((name): readonly [string, readonly string[]] => [
      name,
      [...kindFields].flatMap(([kind, takes]) =>
        takes.has(name) ? [kind] : [],
      ),
    ])
    .filter(([, kinds]) => kinds.length < kindFields.size),
);

/** The schema a topic's change is read by, as a help answer shows it. */
export function topicSchema(topic: HelpTopic): z.ZodType {
  if (topic === 'remove') {
    return removeSchema;
  }
  return isRecordKind(topic) ? putSchemas[topic] : drawingSchema(topic);
}

/** {@link topicSchema} as a compact JSON Schema, as an agent reads it. */
export function topicJsonSchema(topic: HelpTopic): Record<string, unknown> {
  return compacted(
    z.toJSONSchema(topicSchema(topic), {
      io: 'input',
      unrepresentable: 'any',
    }) as Record<string, unknown>,
  );
}

/**
 * Reads each change of a batch by the full schema of its op, or the lines
 * refusing the first that does not fit, naming its index, its op and the
 * fields it expected.
 */
export function readChanges(
  raw: readonly z.infer<typeof advertisedChangeSchema>[],
): Result.Result<readonly Change[], readonly string[]> {
  const changes: Change[] = [];
  for (const [index, item] of raw.entries()) {
    const schema = schemaFor(item);
    const read = parsedChange(item);
    if (!read.success) {
      const topic = topicOf(item);
      return Result.fail([
        `The change at index ${String(index)} (${describedOp(item)}) does not fit its fields, so none of the batch was applied and the file is as it was.`,
        ...read.error.issues.map(
          (issue) =>
            `${issue.path.length === 0 ? 'change' : issue.path.join('.')}: ${issue.message}`,
        ),
        ...(topic === undefined
          ? [
              '`put` and `remove` need `record`: element, threat, mitigation, assumption, diagram or metadata.',
            ]
          : [
              `saer_change_help with topic ${quotedForTerminal(topic)} gives its fields.`,
            ]),
      ]);
    }
    const unknown = unknownFields(schema, item);
    if (unknown.length > 0) {
      return Result.fail([
        `The change at index ${String(index)} (${describedOp(item)}) names ${unknown.map((name) => `\`${name}\``).join(', ')}, which it does not take, so none of the batch was applied and the file is as it was.`,
        `saer_change_help with topic ${quotedForTerminal(topicOf(item) ?? 'remove')} gives its fields.`,
      ]);
    }
    changes.push(read.data);
  }
  return Result.succeed(changes);
}

/**
 * The keys of a change its op's schema does not hold, which a parse would
 * drop silently, so a misspelt field never reads as a patch that changed
 * nothing.
 */
function unknownFields(
  schema: z.ZodType,
  item: Readonly<Record<string, unknown>>,
): readonly string[] {
  if (!(schema instanceof z.ZodObject)) {
    return [];
  }
  const known = new Set(Object.keys(schema.shape));
  return Object.keys(item).filter((name) => !known.has(name));
}

function schemaFor(item: z.infer<typeof advertisedChangeSchema>): z.ZodType {
  if (item.op === 'remove') {
    return removeSchema;
  }
  if (item.op === 'put') {
    return item.record === undefined ? unnamedPut : putSchemas[item.record];
  }
  return drawingSchema(item.op);
}

const unnamedPut = putBase.extend({ record: z.enum(recordKinds) });

/** A change read by the full schema of its op, typed as the change it is. */
function parsedChange(
  item: z.infer<typeof advertisedChangeSchema>,
): z.ZodSafeParseResult<Change> {
  if (item.op === 'remove') {
    return removeSchema.safeParse(item);
  }
  if (item.op === 'place_element') {
    return placeSchema.safeParse(item);
  }
  if (item.op === 'unplace_element') {
    return unplaceSchema.safeParse(item);
  }
  if (item.op !== 'put') {
    return modelEditSchema.safeParse(item);
  }
  switch (item.record) {
    case 'element':
      return putElementSchema.safeParse(item);
    case 'threat':
      return putThreatSchema.safeParse(item);
    case 'mitigation':
      return putMitigationSchema.safeParse(item);
    case 'assumption':
      return putAssumptionSchema.safeParse(item);
    case 'diagram':
      return putDiagramSchema.safeParse(item);
    case 'metadata':
      return putMetadataSchema.safeParse(item);
    case undefined:
    default:
      return unnamedPut.pipe(z.never()).safeParse(item);
  }
}

function topicOf(
  item: z.infer<typeof advertisedChangeSchema>,
): HelpTopic | undefined {
  if (item.op === 'remove') {
    return 'remove';
  }
  return item.op === 'put' ? item.record : item.op;
}

/** A change's op as a refusal names it, with the record a `put` writes. */
export function describedOp(
  item: z.infer<typeof advertisedChangeSchema>,
): string {
  return item.op === 'put' && item.record !== undefined
    ? `put ${item.record}`
    : item.op;
}

/** The batch's changes as the steps that apply them. */
export function changeSteps(changes: readonly Change[]): readonly EditStep[] {
  return changes.map((change) => (model) => editsFor(model, change));
}

type Expanded = Result.Result<readonly ModelEdit[], EditFailure>;

function editsFor(model: Model, change: Change): Expanded {
  if (change.op === 'put') {
    return Result.flatMap(withWholeTexts(model, change), (whole) =>
      putEdits(model, whole),
    );
  }
  if (change.op === 'remove') {
    return asEdit(removal(change), change, '');
  }
  if (change.op === 'place_element' || change.op === 'unplace_element') {
    return Result.succeed(
      [change.element].flat().map((element) => ({ ...change, element })),
    );
  }
  return Result.succeed([change]);
}

const proseFields = ['description', 'prose', 'reasonOutOfScope', 'text'];

type PutChange = Extract<Change, { op: 'put' }>;

function withWholeTexts(
  model: Model,
  change: PutChange,
): Result.Result<PutChange, EditFailure> {
  const held = new Map<string, unknown>(
    Object.entries(heldBy(model, change) ?? {}),
  );
  let whole = change;
  let refusal: string | undefined;
  for (const [name, given] of Object.entries(change)) {
    const part = z.union([appendedSchema, replacedSchema]).safeParse(given);
    if (!proseFields.includes(name) || !part.success) {
      continue;
    }
    const text = held.get(name);
    const changed =
      typeof text === 'string' ? changedText(text, part.data) : undefined;
    if (changed === undefined) {
      refusal ??= `there is no \`${name}\` yet to add to or replace words in: give it whole`;
    }
    if (typeof changed === 'number') {
      refusal ??= `\`${name}\` holds the words to \`replace\` ${changed === 0 ? 'nowhere' : `${String(changed)} times`}, and they have to occur in it once`;
    }
    whole = {
      ...whole,
      [name]: typeof changed === 'string' ? changed : 'as given',
    };
  }
  return refusal === undefined
    ? Result.succeed(whole)
    : Result.flatMap(putEdits(model, whole), () => refused(change, refusal));
}

function heldBy(model: Model, change: PutChange): object | undefined {
  switch (change.record) {
    case 'element':
      return model.elements.find(({ id }) => id === change.id);
    case 'threat':
      return model.threats.find(({ id }) => id === change.id);
    case 'mitigation':
      return model.mitigations.find(({ id }) => id === change.id);
    case 'assumption':
      return model.assumptions.find(({ id }) => id === change.id);
    case 'metadata':
      return model.metadata;
    case 'diagram':
    default:
      return undefined;
  }
}

function changedText(
  text: string,
  part:
    | { readonly append: string }
    | { readonly replace: string; readonly with: string },
): string | number {
  if ('append' in part) {
    return text.trim() === ''
      ? part.append
      : `${text.trimEnd()}\n\n${part.append}`;
  }
  let times = 0;
  let at = -1;
  for (
    let next = text.indexOf(part.replace);
    next >= 0;
    next = text.indexOf(part.replace, next + 1)
  ) {
    times += 1;
    at = next;
  }
  return times === 1
    ? `${text.slice(0, at)}${part.with}${text.slice(at + part.replace.length)}`
    : times;
}

function putEdits(model: Model, change: PutChange): Expanded {
  switch (change.record) {
    case 'threat':
      return threatPut(model, change);
    case 'mitigation':
      return mitigationPut(model, change);
    case 'assumption':
      return assumptionPut(model, change);
    case 'element':
      return elementPut(model, change);
    case 'diagram':
      if (
        !model.diagrams.some(({ id }) => id === change.id) &&
        model.diagrams.some(({ title }) => title === change.id)
      ) {
        return refused(
          change,
          `${quotedForTerminal(change.id)} is a diagram's title, and a put names a diagram by its id`,
        );
      }
      return Result.succeed([
        model.diagrams.some(({ id }) => id === change.id)
          ? { op: 'rename_diagram', diagram: change.id, title: change.title }
          : { op: 'add_diagram', diagram: change.id, title: change.title },
      ]);
    case 'metadata':
    default: {
      const fields = fieldsOf(change);
      return Object.keys(definedOnly(fields)).length === 0
        ? namesNoField(change, 'the model')
        : asEdit({ op: 'set_model_metadata', ...fields }, change, '');
    }
  }
}

function removal(
  change: z.output<typeof removeSchema>,
): Record<string, unknown> {
  switch (change.record) {
    case 'element':
      return { op: 'remove_element', element: change.id };
    case 'threat':
      return { op: 'remove_threat', threat: change.id };
    case 'mitigation':
      return { op: 'remove_mitigation', mitigation: change.id };
    case 'assumption':
      return { op: 'remove_assumption', assumption: change.id };
    case 'diagram':
    default:
      return { op: 'remove_diagram', diagram: change.id };
  }
}

function fieldsOf<Put extends { op: 'put'; record: string }>(
  change: Put,
): Omit<Put, 'op' | 'record'> {
  const { op: _op, record: _record, ...fields } = change;
  return fields;
}

function threatPut(model: Model, change: PutThreat): Expanded {
  const held = model.threats.find(({ id }) => id === change.id);
  const fields = definedOnly(fieldsOf(change));
  const numbered = model.threats.find(
    ({ number }) => String(number) === change.id,
  );
  if (held === undefined && numbered !== undefined) {
    return refused(
      change,
      `${quotedForTerminal(change.id)} is the number of threat ${quotedForTerminal(numbered.id)}, and a put names a threat by its id`,
    );
  }
  if (held === undefined) {
    return asEdit(
      { op: 'add_threat', threat: fields },
      change,
      'a new threat takes `title`, `category`, `severity`, `status`, `description` and `elements`',
    );
  }
  if (onlyNames(fields)) {
    return namesNoField(change, heldRecord(change));
  }
  const { number: _number, ...kept } = held;
  return asEdit(
    { op: 'replace_threat', threat: { ...kept, ...fields } },
    change,
    '',
  );
}

function mitigationPut(model: Model, change: PutMitigation): Expanded {
  const held = model.mitigations.find(({ id }) => id === change.id);
  const fields = definedOnly(fieldsOf(change));
  if (held === undefined) {
    return asEdit(
      { op: 'add_mitigation', mitigation: fields },
      change,
      'a new mitigation takes `title`, `prose`, `status` and `threats`',
    );
  }
  return onlyNames(fields)
    ? namesNoField(change, heldRecord(change))
    : asEdit(
        { op: 'replace_mitigation', mitigation: { ...held, ...fields } },
        change,
        '',
      );
}

function assumptionPut(model: Model, change: PutAssumption): Expanded {
  const held = model.assumptions.find(({ id }) => id === change.id);
  const fields = definedOnly(fieldsOf(change));
  if (held === undefined) {
    return asEdit(
      { op: 'add_assumption', assumption: { threats: [], ...fields } },
      change,
      'a new assumption takes `prose` and `threats`',
    );
  }
  return onlyNames(fields)
    ? namesNoField(change, heldRecord(change))
    : asEdit(
        { op: 'replace_assumption', assumption: { ...held, ...fields } },
        change,
        '',
      );
}

function onlyNames(fields: Readonly<Record<string, unknown>>): boolean {
  return Object.keys(fields).every((name) => name === 'id');
}

function heldRecord(change: {
  readonly record: string;
  readonly id: string;
}): string {
  return `${change.record} ${quotedForTerminal(change.id)}`;
}

function namesNoField(
  change: { readonly record: string },
  held: string,
): Expanded {
  return refused(change, `it names no field of ${held} to change`);
}

const elementDetailFields = [
  'description',
  'links',
  'tags',
  'outOfScope',
  'reasonOutOfScope',
] as const;

const placingFields = ['placement', 'source', 'target'] as const;

function elementPut(model: Model, change: PutElement): Expanded {
  const held = model.elements.find(({ id }) => id === change.id);
  const { op: _op, record: _record, ...given } = change;
  const fields: Record<string, unknown> & { readonly id: string } = {
    ...definedOnly(given),
    id: change.id,
  };
  const kind = held?.kind ?? change.kind;
  const takes = kind === undefined ? undefined : kindFields.get(kind);
  const foreign =
    takes === undefined
      ? []
      : Object.keys(fields).filter(
          (name) => !(name in putElementKeys) && !takes.has(name),
        );
  if (
    foreign.length > 0 &&
    (held === undefined ||
      change.kind === undefined ||
      change.kind === held.kind)
  ) {
    return refused(
      change,
      `a ${String(kind)} takes no ${foreign.map((name) => `\`${name}\``).join(', ')}`,
    );
  }
  if (held === undefined) {
    const { diagram, unset, ...element } = fields;
    if (diagram === undefined || unset !== undefined) {
      return refused(
        change,
        unset === undefined
          ? 'a new element takes `diagram`, the diagram it joins'
          : 'a new element has nothing to `unset`',
      );
    }
    if (element['accent'] === 'none') {
      return refused(
        change,
        'a new element has no accent to clear: leave `accent` out',
      );
    }
    return asEdit(
      { op: 'add_element', diagram, element },
      change,
      'a new element takes `kind`, `name` and, by its kind, `placement`, `shape` or `source` and `target`',
    );
  }
  if (change.kind !== undefined && change.kind !== held.kind) {
    return refused(
      change,
      `element ${quotedForTerminal(held.id)} is a ${held.kind}, and no change changes an element's kind`,
    );
  }
  if (fields['shape'] === 'auto' || isBeside(fields['shape'])) {
    return refused(
      change,
      '`shape` "auto" or `{beside}` places a new boundary only: give a held one a box or a curve, or move it with lay_out_diagram',
    );
  }
  const moved = placingFields.find((name) => fields[name] !== undefined);
  if (moved !== undefined) {
    return refused(
      change,
      `\`${moved}\` places a new element only: move a held one with place_element, move_element, reconnect_flow or set_flow_end_position`,
    );
  }
  return elementPatches(change, held.kind, fields);
}

function isBeside(shape: unknown): boolean {
  return typeof shape === 'object' && shape !== null && 'beside' in shape;
}

function elementPatches(
  change: PutElement,
  kind: string,
  fields: Record<string, unknown>,
): Expanded {
  const element = change.id;
  const { unset = [] } = change;
  const diagram =
    typeof fields['diagram'] === 'string' ? fields['diagram'] : undefined;
  const edits: Record<string, unknown>[] = [];
  if (fields['name'] !== undefined) {
    edits.push({ op: 'rename_element', element, name: fields['name'] });
  }
  if (fields['text'] !== undefined) {
    edits.push({ op: 'edit_note', element, text: fields['text'] });
  }
  const details = Object.fromEntries(
    elementDetailFields
      .filter((name) => fields[name] !== undefined)
      .map((name) => [name, fields[name]]),
  );
  if (Object.keys(details).length > 0) {
    edits.push({ op: 'set_element_details', element, ...details });
  }
  const properties = Object.fromEntries(
    Object.entries(fields).filter(([name]) => !nonPropertyFields.has(name)),
  );
  if (Object.keys(properties).length > 0 || unset.length > 0) {
    edits.push({
      op: 'set_element_properties',
      element,
      properties: { kind, ...properties },
      ...(unset.length === 0 ? {} : { unset }),
    });
  }
  if (fields['shape'] !== undefined) {
    edits.push({
      op: 'set_boundary_shape',
      element,
      diagram,
      shape: fields['shape'],
    });
  }
  if (fields['waypoints'] !== undefined) {
    edits.push({
      op: 'set_flow_waypoints',
      element,
      diagram,
      waypoints: fields['waypoints'],
    });
  }
  if (fields['bidirectional'] !== undefined) {
    edits.push({
      op: 'set_flow_direction',
      element,
      bidirectional: fields['bidirectional'],
    });
  }
  if (fields['accent'] !== undefined) {
    edits.push({
      op: 'set_accent',
      elements: [element],
      diagram,
      accent: fields['accent'],
    });
  }
  if (edits.length === 0) {
    return namesNoField(change, heldRecord(change));
  }
  if (
    diagram !== undefined &&
    !['shape', 'waypoints', 'accent'].some((name) => fields[name] !== undefined)
  ) {
    return refused(
      change,
      '`diagram` on a held element names the drawing its `accent`, `shape` or `waypoints` change, and this put changes none',
    );
  }
  const read = z.array(modelEditSchema).safeParse(edits);
  return read.success
    ? Result.succeed(read.data)
    : Result.fail(
        EditFailure.RefusedChange({
          reason: read.error.issues
            .map(
              (issue) =>
                `${issue.path.slice(1).join('.') || 'element'}: ${issue.message}`,
            )
            .join('; '),
        }),
      );
}

const nonPropertyFields = new Set<string>([
  'id',
  'kind',
  'diagram',
  'name',
  'text',
  'accent',
  'unset',
  'bidirectional',
  ...elementDetailFields,
  ...placingFields,
  'shape',
  'waypoints',
]);

function asEdit(
  edit: Record<string, unknown>,
  change: { readonly record: string },
  needs: string,
): Expanded {
  const read = modelEditSchema.safeParse(edit);
  if (read.success) {
    return Result.succeed([read.data]);
  }
  return Result.fail(
    EditFailure.RefusedChange({
      reason: [
        ...(needs === '' ? [] : [needs]),
        ...read.error.issues.map((issue) => {
          const field = issue.path.slice(1).join('.') || change.record;
          return field.endsWith('category')
            ? `${field}: one string, the methodology and the category joined by a slash`
            : `${field}: ${issue.message}`;
        }),
      ].join('; '),
    }),
  );
}

function refused(
  change: { readonly record: string },
  reason: string,
): Result.Result<never, EditFailure> {
  return Result.fail(
    EditFailure.RefusedChange({ reason: `put ${change.record}: ${reason}` }),
  );
}

function definedOnly(fields: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  );
}
