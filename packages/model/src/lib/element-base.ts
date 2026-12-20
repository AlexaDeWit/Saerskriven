import { z } from 'zod';
import { elementIdSchema } from './ids.js';
import { linksSchema } from './links.js';
import { tagsSchema } from './tags.js';
import { acceptedTextSchema } from './text.js';

/** The facts every element holds, whatever its kind, its links and tags included. */
export const elementBaseSchema = z.object({
  id: elementIdSchema,
  name: acceptedTextSchema,
  description: acceptedTextSchema,
  links: linksSchema,
  tags: tagsSchema,
  outOfScope: z.boolean(),
  reasonOutOfScope: acceptedTextSchema,
});
