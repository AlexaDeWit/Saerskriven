import {
  OperationFailure,
  addAssumption,
  addMitigation,
  addThreat,
  assumptionIdSchema,
  assumptionSchema,
  assumptionStatusSchema,
  elementIdSchema,
  givenTagsSchema,
  mitigationIdSchema,
  mitigationSchema,
  nextThreatNumber,
  normalizedTags,
  removeAssumption,
  removeMitigation,
  removeThreat,
  replaceAssumption,
  replaceMitigation,
  replaceThreat,
  threatIdSchema,
  threatSchema,
  type Model,
  type ReferenceCheck,
  type Threat,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import { unappliedEdit } from './operation-failure.js';

const replacedThreatSchema = threatSchema
  .omit({ number: true })
  .extend({ tags: givenTagsSchema.optional() });

const addedThreatSchema = replacedThreatSchema.extend({
  appliesToModel: z.boolean().default(false),
});

const addedAssumptionSchema = assumptionSchema.extend({
  status: assumptionStatusSchema.default('unconfirmed'),
  elements: z.array(elementIdSchema).default([]),
  appliesToModel: z.boolean().default(false),
});

/**
 * The threat, mitigation and assumption variants of the edit union, in the
 * order it lists them.
 */
export const registerEditSchemas = [
  z.object({ op: z.literal('add_threat'), threat: addedThreatSchema }),
  z.object({ op: z.literal('replace_threat'), threat: replacedThreatSchema }),
  z.object({ op: z.literal('remove_threat'), threat: threatIdSchema }),
  z.object({ op: z.literal('add_mitigation'), mitigation: mitigationSchema }),
  z.object({
    op: z.literal('replace_mitigation'),
    mitigation: mitigationSchema,
  }),
  z.object({
    op: z.literal('remove_mitigation'),
    mitigation: mitigationIdSchema,
  }),
  z.object({
    op: z.literal('add_assumption'),
    assumption: addedAssumptionSchema,
  }),
  z.object({
    op: z.literal('replace_assumption'),
    assumption: assumptionSchema,
  }),
  z.object({
    op: z.literal('remove_assumption'),
    assumption: assumptionIdSchema,
  }),
] as const;

/** One threat, mitigation or assumption edit. */
export type RegisterEdit = z.infer<(typeof registerEditSchemas)[number]>;

const registerOps = new Set<string>(
  registerEditSchemas.map((schema) => schema.shape.op.value),
);

/** Whether `edit` is one of {@link registerEditSchemas}. */
export function isRegisterEdit(edit: {
  readonly op: string;
}): edit is RegisterEdit {
  return registerOps.has(edit.op);
}

const later: ReferenceCheck = 'later';

/**
 * Applies one threat, mitigation or assumption edit. A threat edit carries no
 * number: an added threat takes the next one, and a replaced one keeps the
 * number it holds. Tags are trimmed and kept once each.
 */
export function applyRegisterEdit(
  model: Model,
  edit: RegisterEdit,
): Result.Result<Model, OperationFailure> {
  switch (edit.op) {
    case 'add_threat':
      return addThreat(
        model,
        numbered(edit.threat, nextThreatNumber(model)),
        later,
      );
    case 'replace_threat':
      return Result.flatMap(
        Result.fromNullishOr(
          model.threats.find(({ id }) => id === edit.threat.id),
          () => OperationFailure.UnknownThreat({ threatId: edit.threat.id }),
        ),
        ({ number }) =>
          replaceThreat(model, numbered(edit.threat, number), later),
      );
    case 'remove_threat':
      return removeThreat(model, edit.threat);
    case 'add_mitigation':
      return addMitigation(model, edit.mitigation, later);
    case 'replace_mitigation':
      return replaceMitigation(model, edit.mitigation, later);
    case 'remove_mitigation':
      return removeMitigation(model, edit.mitigation);
    case 'add_assumption':
      return addAssumption(model, edit.assumption, later);
    case 'replace_assumption':
      return replaceAssumption(model, edit.assumption, later);
    case 'remove_assumption':
      return removeAssumption(model, edit.assumption);
    default:
      return unappliedEdit(edit);
  }
}

function numbered(
  threat: z.infer<typeof replacedThreatSchema>,
  number: number,
): Threat {
  const tags = normalizedTags(threat.tags ?? []);
  return { ...threat, number, tags: tags.length === 0 ? undefined : tags };
}
