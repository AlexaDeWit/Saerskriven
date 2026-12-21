import { Result } from 'effect';
import { z } from 'zod';
import { createArgumentsSchema, createModel } from './create.js';
import {
  importArgumentsSchema,
  importIntoModel,
  importOutputSchema,
  importResultSchema,
  renderImport,
} from './import.js';
import { pathReach } from './path-arguments.js';
import {
  renderWriteReport,
  writeReportOutputSchema,
  writeReportSchema,
} from './write.js';
import type { ModelWorkspace } from './workspace.js';

const actions = ['create', 'import'] as const;

export const newArgumentsSchema = z.object({
  action: z.enum(actions),
  file: z
    .string()
    .describe(
      `create: where to write the new model. import: the OTM, TM-BOM or Threat Dragon file to convert. ${pathReach}`,
    ),
  target: importArgumentsSchema.shape.target.describe(
    'import: where to write the result, by default beside `file`.',
  ),
  title: createArgumentsSchema.shape.title
    .optional()
    .describe('create: what the model is called.'),
  owner: createArgumentsSchema.shape.owner.describe(
    'create: who answers for it.',
  ),
  description: createArgumentsSchema.shape.description.describe(
    'create: what it covers.',
  ),
  contributors: createArgumentsSchema.shape.contributors.describe(
    'create: who worked on it.',
  ),
});

export type NewArguments = z.infer<typeof newArgumentsSchema>;

export const newResultSchema = z.object({
  action: z.enum(actions),
  created: writeReportSchema.optional(),
  imported: importResultSchema.optional(),
});

/** {@link newResultSchema} as the tool advertises it. */
export const newOutputSchema = z.object({
  action: z.enum(actions),
  created: writeReportOutputSchema.optional(),
  imported: importOutputSchema.optional(),
});

export type NewResult = z.infer<typeof newResultSchema>;

export const newDescription = [
  'Write a new model file at a free path, never replacing one. `create` starts an empty Saerskriven YAML model named `title`, which saer_change fills.',
  '`import` converts an Open Threat Model, TM-BOM or Threat Dragon file into Saerskriven YAML, one way; read the divergences it reports. Convert a Threat Dragon file before a change it cannot keep, such as a link, a tag or an assumption.',
].join(' ');

/** The new file `action` writes, or the lines refusing it. */
export function newModel(
  workspace: ModelWorkspace,
  args: NewArguments,
): Result.Result<NewResult, readonly string[]> {
  const { action, file, target, title, ...metadata } = args;
  if (action === 'import') {
    const foreign = [
      title,
      metadata.owner,
      metadata.description,
      metadata.contributors,
    ].some((value) => value !== undefined);
    return foreign
      ? Result.fail([
          'An import takes its metadata from the file it converts: leave out `title`, `owner`, `description` and `contributors`.',
        ])
      : Result.map(
          importIntoModel(workspace, { file, target }),
          (imported) => ({
            action,
            imported,
          }),
        );
  }
  if (title === undefined || target !== undefined) {
    return Result.fail([
      title === undefined
        ? 'A new model takes `title`.'
        : 'A new model is written at `file`; `target` is for an import.',
    ]);
  }
  return Result.map(
    createModel(workspace, { file, title, ...metadata }),
    (created) => ({ action, created }),
  );
}

/** The new file as the lines its text result carries. */
export function renderNew(result: NewResult): readonly string[] {
  if (result.imported !== undefined) {
    return renderImport(result.imported);
  }
  return result.created === undefined ? [] : renderWriteReport(result.created);
}
