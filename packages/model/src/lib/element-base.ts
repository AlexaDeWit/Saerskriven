import { z } from 'zod';
import { elementIdSchema } from './ids.js';
import { linksSchema } from './links.js';
import { acceptedTextSchema } from './text.js';

/** The facts every element holds, whatever its kind, its links included. */
export const elementBaseSchema = z.object({
  id: elementIdSchema,
  name: acceptedTextSchema,
  description: acceptedTextSchema,
  links: linksSchema,
  outOfScope: z.boolean(),
  reasonOutOfScope: acceptedTextSchema,
});
