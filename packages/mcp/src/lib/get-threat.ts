import { escapedForTerminal } from '@saerskriven/formats';
import {
  assumptionSchema,
  mitigationSchema,
  recordsLinkedTo,
  threatCountByElement,
  threatFlagSchema,
  threatFlags,
  type Threat,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import {
  elementRow,
  elementRowSchema,
  elementsOnDiagrams,
  renderElement,
} from './element-rows.js';
import { fileArgumentSchema } from './path-arguments.js';
import {
  readNamed,
  readingSchema,
  renderReading,
  reportedReading,
  type ModelReading,
} from './reading.js';
import {
  appliesToModelQualifier,
  renderAssumptionLines,
  renderLinks,
  renderMitigation,
  renderTags,
  threatReadQualifiers,
} from './record-rows.js';
import {
  renderFlags,
  threatHeadingLine,
  threatNamed,
  threatRecord,
  threatRecordSchema,
} from './threat-rows.js';
import type { ModelWorkspace } from './workspace.js';

export const getThreatArgumentsSchema = fileArgumentSchema.extend({
  ref: z
    .string()
    .describe(
      'Which threat to read: its number as digits, or its id. An id is tried first, so a model whose threat ids are digits is read by id rather than by number.',
    ),
});

export type GetThreatArguments = z.infer<typeof getThreatArgumentsSchema>;

export const getThreatResultSchema = readingSchema.extend({
  threat: threatRecordSchema,
  flags: z
    .array(threatFlagSchema)
    .optional()
    .describe('The flags raised on the threat, where any is.'),
  elements: z
    .array(elementRowSchema)
    .describe(
      'The elements the threat attaches to, as rows: saer_get reads one in full.',
    ),
  mitigations: z.array(mitigationSchema),
  assumptions: z.array(assumptionSchema),
});

export type GetThreatResult = z.infer<typeof getThreatResultSchema>;

/**
 * One threat with everything the model links to it, or the lines saying why
 * there is no such threat. The mitigations and assumptions are the ones
 * naming this threat, which is a link the threat record itself does not
 * carry.
 */
export function getThreat(
  workspace: ModelWorkspace,
  args: GetThreatArguments,
): Result.Result<GetThreatResult, readonly string[]> {
  return Result.flatMap(readNamed(workspace, args.file), (reading) =>
    Result.map(threatNamed(reading.model, args.ref), (threat) =>
      recorded(reading, threat),
    ),
  );
}

/** The threat as the lines its text result carries. */
export function renderThreatRecord(result: GetThreatResult): readonly string[] {
  const { threat } = result;
  return [
    ...renderReading(result),
    `threat ${threatHeadingLine(threat)}`,
    `status: ${threat.status}`,
    `severity: ${threat.severity}`,
    `category: ${escapedForTerminal(threat.category)}`,
    renderFlags(result.flags ?? []),
    `description: ${escapedForTerminal(threat.description)}`,
    ...renderLinks(threat),
    ...renderTags(threat),
    `${appliesToModelQualifier}: ${threat.appliesToModel ? 'yes' : 'no'}`,
    'elements:',
    ...result.elements.flatMap(renderElement),
    'mitigations:',
    ...result.mitigations.flatMap((mitigation) =>
      renderMitigation(mitigation).map((line) => `  ${line}`),
    ),
    'assumptions:',
    ...result.assumptions.flatMap((assumption) =>
      renderAssumptionLines(assumption, threatReadQualifiers(assumption)).map(
        (line) => `  ${line}`,
      ),
    ),
  ];
}

function recorded(reading: ModelReading, threat: Threat): GetThreatResult {
  const { model } = reading;
  const attached = new Set<string>(threat.elements);
  const counts = threatCountByElement(model);
  const flags = threatFlags(model, threat);
  return {
    ...reportedReading(reading),
    threat: threatRecord(threat),
    ...(flags.length === 0 ? {} : { flags: [...flags] }),
    elements: elementsOnDiagrams(model, model.diagrams)
      .filter((placed) => attached.has(placed.element.id))
      .map((placed) => elementRow(placed, counts)),
    mitigations: recordsLinkedTo(model.mitigations, threat.id),
    assumptions: recordsLinkedTo(model.assumptions, threat.id),
  };
}
