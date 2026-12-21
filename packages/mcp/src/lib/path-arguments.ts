import { z } from 'zod';

export const pathReach =
  'Relative to the server root, or absolute (outside it, in a host-listed directory).';

export const fileArgumentSchema = z.object({
  file: z
    .string()
    .optional()
    .describe(`The model file. ${pathReach} Omit for the default model.`),
});
