import { z } from 'zod';
import { assumptionIdSchema, elementIdSchema, threatIdSchema } from './ids.js';
import { linksSchema } from './links.js';
import { acceptedTextSchema } from './text.js';

/**
 * Whether the assumption still holds. `unconfirmed` is an assumption no one
 * has checked yet, and it raises no flag. An `invalidated` assumption raises
 * the `rests-on-invalidated-assumption` flag on each threat it links, which
 * `threatFlags` derives.
 */
export const assumptionStatusSchema = z.enum([
  'unconfirmed',
  'valid',
  'invalidated',
]);

/** Assumption status. */
export type AssumptionStatus = z.infer<typeof assumptionStatusSchema>;

/**
 * One assumption the analysis rests on. It applies to the model, to the
 * threats it links by id, to the elements it links by id, or to any of these
 * together. `appliesToModel` is a stored reference, never inferred from empty
 * `threats` and `elements` lists. `prose` is markdown, and `links`
 * point outside the model. Whether the ids
 * resolve is checked by parseModel, not here.
 */
export const assumptionSchema = z.object({
  id: assumptionIdSchema,
  prose: acceptedTextSchema,
  links: linksSchema,
  status: assumptionStatusSchema,
  threats: z.array(threatIdSchema),
  elements: z.array(elementIdSchema),
  appliesToModel: z.boolean(),
});

/** Assumption record. */
export type Assumption = z.infer<typeof assumptionSchema>;

/** Assumption record as {@link assumptionSchema} accepts it. */
export type AssumptionInput = z.input<typeof assumptionSchema>;
