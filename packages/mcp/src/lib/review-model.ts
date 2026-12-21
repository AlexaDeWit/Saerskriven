import { Result } from 'effect';
import type { z } from 'zod';
import { readBudget } from './budget.js';
import { coverageOf, renderCoverage } from './coverage.js';
import { fileArgumentSchema } from './path-arguments.js';
import {
  PromptFailure,
  briefDataReminder,
  type PromptParts,
} from './prompt-result.js';
import { readNamed } from './reading.js';
import { registerFiltersSchema, registerBody, registerOf } from './register.js';
import type { ModelWorkspace } from './workspace.js';

/**
 * What `review_model` takes: the file, and the filters the register takes,
 * which narrow the review to the threats they keep. Every argument is
 * optional, so a host may send none at all, and the schema reads a missing set
 * of arguments as an empty one.
 */
export const reviewModelArgumentsSchema = fileArgumentSchema
  .extend(registerFiltersSchema.shape)
  .prefault({});

export type ReviewModelArguments = z.infer<typeof reviewModelArgumentsSchema>;

export const reviewModelDescription =
  'Review a Saerskriven threat model: its coverage summary and its register, with a brief asking for gaps, open threats and records that do not hold together. `diagram`, `element`, `status`, `severity` and `tag` narrow it as saer_report `register` does, and a register too long to send whole comes as its overview, which the brief says how to read on from.';

/**
 * The brief of a model review. It is fixed text, so no text out of a model
 * file reaches it.
 */
export const reviewBrief: readonly string[] = [
  'Review the threat model in the data above, which is its coverage summary followed by its register.',
  'Name the elements no threat references, which saer_report `coverage` lists with `section` `unanalyzed`, and say of each whether it needs analysis or is out of scope for a stated reason.',
  'Name the open threats by severity, and say of each whether a mitigation is written for it.',
  'Look for threats whose category, severity or attached elements do not match their description, and for mitigations that do not address the threat they name.',
  'Report the findings as a list the user can act on. Change the model with saer_change only once the user agrees, quoting the revision in the data above.',
  briefDataReminder,
];

/**
 * The brief of a review whose register came as its overview, since the
 * whole of it would pass the read budget. It is fixed text too.
 */
export const overviewBrief: readonly string[] = [
  'The register above is its overview table alone, since the whole register is too long to send at once.',
  'Work through it a part at a time: saer_report `coverage` with `section` lists the elements no threat references, saer_find `threats` with filters such as `diagram`, `status` and `severity` finds the threats of one part, and saer_get reads one threat with its linked records.',
  ...reviewBrief,
];

/**
 * The coverage summary and the register of one reading of the model, or the
 * failure saying there is no model to review or no diagram of that name.
 * Both come from the one read, so they describe the same revision. The
 * coverage's list of diagrams stops at half the read budget, and the register
 * stops at the read budget with the coverage and the brief beside it.
 */
export function reviewModel(
  workspace: ModelWorkspace,
  args: ReviewModelArguments,
): Result.Result<PromptParts, PromptFailure> {
  return Result.flatMap(
    Result.mapError(readNamed(workspace, args.file), () =>
      PromptFailure.NoModel(),
    ),
    (reading) =>
      Result.mapError(
        Result.flatMap(
          coverageOf(reading, { diagram: args.diagram }, readBudget / 2),
          (covered) => {
            const coverage = renderCoverage(covered);
            return Result.map(
              registerOf(reading, args, [...coverage, ...overviewBrief]),
              (registered) => ({
                data: [...coverage, 'register:', ...registerBody(registered)],
                brief:
                  registered.form === 'whole' ? reviewBrief : overviewBrief,
              }),
            );
          },
        ),
        () => PromptFailure.NoSuchDiagram(),
      ),
  );
}
