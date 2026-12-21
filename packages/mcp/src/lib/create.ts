import {
  emptyModel,
  modelMetadataSchema,
  type Model,
} from '@saerskriven/model';
import type { Result } from 'effect';
import { z } from 'zod';
import { pathReach } from './path-arguments.js';
import { createdModel, type WriteReport } from './write.js';
import type { ModelWorkspace } from './workspace.js';

const metadata = modelMetadataSchema.shape;

export const createArgumentsSchema = z.object({
  file: z
    .string()
    .describe(
      `Where to write the new model. ${pathReach} The call is refused when a file is already there, so this never replaces one.`,
    ),
  title: metadata.title.describe('What the model is called.'),
  owner: metadata.owner
    .optional()
    .describe(
      'Who answers for the model. Left out, the field is written empty, and saer_change sets it later with a `put` of the metadata.',
    ),
  description: metadata.description
    .optional()
    .describe('What the model covers. Left out, the field is written empty.'),
  contributors: metadata.contributors
    .optional()
    .describe(
      'Who worked on the model, one name per entry. Left out, the list is written empty.',
    ),
});

export type CreateArguments = z.infer<typeof createArgumentsSchema>;

export type CreateResult = WriteReport;

/** Create an empty model without replacing an existing file. */
export function createModel(
  workspace: ModelWorkspace,
  args: CreateArguments,
): Result.Result<CreateResult, readonly string[]> {
  return createdModel(workspace, args.file, described(args), []);
}

function described(args: CreateArguments): Model {
  return {
    ...emptyModel,
    metadata: {
      title: args.title,
      owner: args.owner ?? '',
      description: args.description ?? '',
      contributors: args.contributors ?? [],
    },
  };
}
