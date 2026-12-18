import {
  elementsWithoutThreats,
  openThreatsBySeverity,
  severitySchema,
  threatCountByElement,
  type Model,
  type Severity,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import {
  elementRow,
  elementRowSchema,
  elementsOnDiagrams,
  renderElement,
} from './element-rows.js';
import {
  drawingChecks,
  drawingChecksSchema,
  renderDrawingChecks,
} from './drawing-checks.js';
import { defaultedFileSentence, fileArgumentSchema } from './path-arguments.js';
import {
  readNamed,
  readingSchema,
  renderReading,
  reportedReading,
  type ModelReading,
} from './reading.js';
import type { ModelWorkspace } from './workspace.js';

export type CoverageArguments = z.infer<typeof fileArgumentSchema>;

const openSeveritySchema = z.object({
  severity: severitySchema,
  count: z.int().nonnegative(),
  threats: z.array(z.int().positive()),
});

export const coverageResultSchema = readingSchema.extend({
  unanalyzed: z.array(elementRowSchema),
  open: z.array(openSeveritySchema),
  perElement: z.array(elementRowSchema),
  drawing: drawingChecksSchema.describe(
    'What makes a diagram hard to read, as the studio lays it out, checking each element by its bounding box. A drawing problem is not an error: the file is valid, and saer_validate does not report these.',
  ),
});

export type CoverageResult = z.infer<typeof coverageResultSchema>;

export const coverageDescription = [
  'Report what one Saerskriven threat model has analyzed and what it has not: the elements no threat references, the open threats grouped by severity, and the number of threats recorded against every element of every diagram.',
  'It also reports what makes each diagram hard to read, so a drawing laid out by coordinates can be checked without rendering it: two actors, processes, stores or notes whose boxes overlap, a flow whose drawn route runs through the box of one that is not one of its ends, and an element a box boundary lists under containedElements but the same diagram draws outside the box. Touching edges count as neither, and a curve boundary is not checked.',
  'Call this to decide where to work next, and to answer whether a model is analyzed at all. Use saer_search_elements where you want to look up particular elements, and saer_search_threats where you want the threats themselves rather than the counts.',
  defaultedFileSentence,
  'This tool takes no other argument and reports on the whole model.',
  'The unanalyzed list means no threat references the element. It may still hold security properties. The count does not say that no data is recorded or that an element is safe. Scope is reported separately. Counts cover recorded threats, and the open groups count only outstanding threats. This tool never writes.',
].join(' ');

/** Reports threat coverage using the model's queries, independently of recorded security properties. */
export function coverage(
  workspace: ModelWorkspace,
  args: CoverageArguments,
): Result.Result<CoverageResult, readonly string[]> {
  return Result.map(readNamed(workspace, args.file), coverageOf);
}

/** The coverage as the lines its text result carries. */
export function renderCoverage(result: CoverageResult): readonly string[] {
  return [
    ...renderReading(result),
    `elements with no threat recorded: ${String(result.unanalyzed.length)}`,
    ...result.unanalyzed.flatMap(renderElement),
    'open threats by severity:',
    ...result.open.map(
      (group) =>
        `  ${group.severity} ${String(group.count)}${group.threats.length === 0 ? '' : `: ${group.threats.map(String).join(', ')}`}`,
    ),
    'threats recorded per element:',
    ...result.perElement.flatMap(renderElement),
    ...renderDrawingChecks(result.drawing),
  ];
}

/** What one model reading covers, for a caller that has read the model already. */
export function coverageOf(reading: ModelReading): CoverageResult {
  const { model } = reading;
  const counts = threatCountByElement(model);
  const placed = elementsOnDiagrams(model, model.diagrams);
  const unanalyzed = new Set<string>(
    elementsWithoutThreats(model).map((element) => element.id),
  );
  return {
    ...reportedReading(reading),
    unanalyzed: placed
      .filter((one) => unanalyzed.has(one.element.id))
      .map((one) => elementRow(one, counts)),
    open: openGroups(model),
    perElement: placed.map((one) => elementRow(one, counts)),
    drawing: drawingChecks(model),
  };
}

function openGroups(model: Model): z.infer<typeof openSeveritySchema>[] {
  const grouped = openThreatsBySeverity(model);
  return severitySchema.options.map((severity: Severity) => ({
    severity,
    count: grouped[severity].length,
    threats: grouped[severity].map((threat) => threat.number),
  }));
}
