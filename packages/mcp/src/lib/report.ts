import { severitySchema, threatStatusSchema } from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import {
  compare,
  compareArgumentsSchema,
  compareResultSchema,
  renderComparison,
} from './compare.js';
import {
  coverage,
  coverageArgumentsSchema,
  coverageResultSchema,
  coverageSections,
  renderCoverage,
} from './coverage.js';
import { divergenceOutputSchema } from './divergence-output.js';
import { pathReach } from './path-arguments.js';
import {
  register,
  registerArgumentsSchema,
  registerResultSchema,
  renderRegisterResult,
} from './register.js';
import {
  renderValidation,
  validate,
  validateArgumentsSchema,
  validateResultSchema,
} from './validate.js';
import type { ModelWorkspace } from './workspace.js';

const reports = ['register', 'coverage', 'divergences', 'compare'] as const;

type Report = (typeof reports)[number];

export const reportArgumentsSchema = z.object({
  report: z.enum(reports),
  file: z
    .string()
    .optional()
    .describe(`The model file. ${pathReach} Omit for the default model.`),
  other: z
    .string()
    .optional()
    .describe(`compare: the second model file. ${pathReach}`),
  diagram: z
    .string()
    .optional()
    .describe('register and coverage: one diagram, by id or exact title.'),
  section: z
    .enum(coverageSections)
    .optional()
    .describe(
      'coverage: one part: `unanalyzed` elements, `perElement` (the rows of saer_find elements), or `drawing` problems.',
    ),
  element: z
    .string()
    .optional()
    .describe('register: the threats on this element.'),
  status: threatStatusSchema
    .optional()
    .describe('register: the threats in this status.'),
  severity: severitySchema
    .optional()
    .describe('register: the threats of this severity.'),
  tag: z
    .string()
    .optional()
    .describe(
      'register: the threats carrying this tag or on an element carrying it.',
    ),
  offset: z
    .int()
    .nonnegative()
    .optional()
    .describe('The `nextOffset` of the last page.'),
});

export type ReportArguments = z.infer<typeof reportArgumentsSchema>;

export const reportResultSchema = z.object({
  report: z.enum(reports),
  register: registerResultSchema.optional(),
  coverage: coverageResultSchema
    .optional()
    .describe(
      'An element is unanalyzed where no threat references it. It may still hold security properties, and the count does not say that an element is safe.',
    ),
  divergences: validateResultSchema.optional(),
  compare: compareResultSchema.optional(),
});

/** {@link reportResultSchema} as the tool advertises it. */
export const reportOutputSchema = reportResultSchema.extend({
  divergences: validateResultSchema
    .extend({ divergences: z.array(divergenceOutputSchema) })
    .optional(),
});

export type ReportResult = z.infer<typeof reportResultSchema>;

export const reportDescription = [
  'The long views of a model, each paged with `offset` at about 4k tokens.',
  '`register`: the Markdown threat register, which filters narrow.',
  '`coverage`: what is analyzed, per diagram, or one `section`.',
  '`divergences`: every place the file and the model do not correspond, or what an import of an OTM or TM-BOM file changes or drops.',
  '`compare`: records two Saerskriven YAML models hold under one id with different fields.',
  'To look something up, use saer_find and saer_get.',
].join(' ');

const takes: Record<Report, ReadonlySet<string>> = {
  register: new Set(registerArgumentsSchema.keyof().options),
  coverage: new Set(coverageArgumentsSchema.keyof().options),
  divergences: new Set(validateArgumentsSchema.keyof().options),
  compare: new Set(compareArgumentsSchema.keyof().options),
};

/** The report asked for, or the lines refusing an argument it does not take. */
export function report(
  workspace: ModelWorkspace,
  args: ReportArguments,
): Result.Result<ReportResult, readonly string[]> {
  const { report: asked, ...given } = args;
  const foreign = Object.entries(given)
    .filter(([name, value]) => value !== undefined && !takes[asked].has(name))
    .map(([name]) => `\`${name}\``);
  if (foreign.length > 0) {
    return Result.fail([
      `The ${asked} report takes no ${foreign.join(', ')}. Each argument's description says which reports take it.`,
    ]);
  }
  switch (asked) {
    case 'register':
      return Result.map(register(workspace, given), (answer) => ({
        report: asked,
        register: answer,
      }));
    case 'coverage':
      return Result.map(coverage(workspace, given), (answer) => ({
        report: asked,
        coverage: answer,
      }));
    case 'divergences':
      return Result.map(validate(workspace, given), (answer) => ({
        report: asked,
        divergences: answer,
      }));
    case 'compare':
    default:
      return given.other === undefined
        ? Result.fail([
            'The compare report takes `other`, the second model file.',
          ])
        : Result.map(
            compare(workspace, { ...given, other: given.other }),
            (answer) => ({ report: asked, compare: answer }),
          );
  }
}

/** The report as the lines its text result carries. */
export function renderReport(result: ReportResult): readonly string[] {
  if (result.register !== undefined) {
    return renderRegisterResult(result.register);
  }
  if (result.coverage !== undefined) {
    return renderCoverage(result.coverage);
  }
  if (result.divergences !== undefined) {
    return renderValidation(result.divergences);
  }
  return result.compare === undefined ? [] : renderComparison(result.compare);
}
