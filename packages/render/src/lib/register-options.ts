import { renderThemeSchema } from '@saerskriven/canvas';
import { z } from 'zod';

/**
 * Controls shared by every register writer: whether the title heading is
 * written, the level of the first heading that is, and the tag that keeps
 * only the threats carrying it or naming an element that carries it.
 */
export const registerOptionsSchema = z.object({
  tag: z.string().optional(),
  title: z.boolean().optional(),
  headingLevel: z
    .union(
      [
        z.literal(1),
        z.literal(2),
        z.literal(3),
        z.literal(4),
        z.literal(5),
        z.literal(6),
      ],
      { error: 'must be a whole number from 1 to 6' },
    )
    .optional(),
});

/** Options for Markdown appearance and optional Mermaid diagrams. */
export const markdownOptionsSchema = registerOptionsSchema.extend({
  theme: renderThemeSchema.optional(),
  styled: z.boolean().optional(),
  includeDiagrams: z.boolean().optional(),
  stylesheet: z.boolean().optional(),
});

/**
 * Heading and tag controls shared by portable and styled registers.
 * `narrowed` says that a caller's own filter took threats out of the model
 * it passed, so a register left with none does not say the model has none.
 */
export type RegisterOptions = z.infer<typeof registerOptionsSchema> & {
  readonly narrowed?: boolean | undefined;
};

/**
 * The Markdown register's options: the heading controls, and for styled
 * output the theme and stylesheet. Diagrams are opt-in Mermaid projections.
 */
export type MarkdownOptions = z.infer<typeof markdownOptionsSchema> &
  Pick<RegisterOptions, 'narrowed'>;
