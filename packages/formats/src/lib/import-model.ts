import { tagRefusal, type ParseIssue } from '@saerskriven/model';
import type { DivergenceDetail } from './divergence-detail.js';
import type { Divergence } from './divergence.js';
import { importBudget } from './import-budget.js';
import type { ImportIssueDetail } from './import-issue-detail.js';
import { isRecord } from './records.js';

/**
 * The state one OTM or TM-BOM import accumulates: the text budget, the
 * divergences it reports, the reference problems it finds, and the source
 * fields a mapping used, so `omitted` reports every other field that holds a
 * value. A null field carries nothing to drop and goes unreported.
 */
export function importContext() {
  const budget = importBudget();
  const used = new WeakMap<object, Set<string>>();
  const divergences: Divergence[] = [];
  const issues: ParseIssue<ImportIssueDetail>[] = [];
  const report = (
    detail: DivergenceDetail,
    reason: Divergence['reason'] = 'narrowed',
  ): void => {
    if (budget.failure !== undefined) {
      return;
    }
    divergences.push({ subject: { kind: 'model' }, detail, reason });
  };
  const problem = (
    path: readonly (string | number)[],
    detail: ImportIssueDetail,
  ): void => {
    issues.push({ path: [...path], detail });
  };
  return {
    text: budget.text,
    id: budget.id,
    reservePath: budget.reservePath,
    get failure() {
      return budget.failure;
    },
    divergences,
    issues,
    report,
    problem,
    fields: <T extends object>(
      value: T,
      keys: readonly (keyof T & string)[],
    ): T => {
      const selected = used.get(value) ?? new Set<string>();
      for (const key of keys) {
        selected.add(key);
      }
      used.set(value, selected);
      return value;
    },
    index: <T>(
      values: readonly T[],
      key: (value: T) => string,
      path: string,
    ): Map<string, T> => indexed(values, key, path, problem),
    omitted: (source: object): void => {
      omittedFields(source, used, report);
    },
  };
}

/** The report and reference checks shared by the two import mappings. */
export type ImportContext = ReturnType<typeof importContext>;

/** The fields an imported element holds whatever its kind, unscoped. */
export function importElement(
  context: ImportContext,
  id: string,
  name: string,
  description = '',
) {
  return {
    id,
    name: context.text([name]),
    description: context.text([description]),
    outOfScope: false,
    reasonOutOfScope: '',
  };
}

/**
 * The tags a source record carries, at `path` in the source, as a record
 * holds them: trimmed, each once, in the source's order. A null entry carries
 * nothing and goes unreported. A tag the model refuses, one of white space
 * alone, over more than one line or past its length, is reported as a field
 * not retained, by its own path.
 */
export function importedTags(
  context: ImportContext,
  given: readonly (string | null)[] | null | undefined,
  path: readonly string[],
): { readonly tags?: string[] } {
  const tags = new Set<string>();
  for (const [index, tag] of (given ?? []).entries()) {
    if (tag === null) {
      continue;
    }
    const trimmed = context.text([tag]).trim();
    if (tagRefusal(trimmed) === undefined) {
      tags.add(trimmed);
    } else {
      context.report(
        {
          code: 'field-not-retained',
          parameters: { path: [...path, String(index)] },
        },
        'unrepresentable',
      );
    }
  }
  return tags.size === 0 ? {} : { tags: [...tags] };
}

/**
 * A mitigation that would link no threat, as one line of the model
 * description with one report line, since no import creates a mitigation
 * without a threat.
 */
export function unlinkedMitigationLine(
  context: ImportContext,
  detail: DivergenceDetail,
  parts: readonly string[],
): string {
  context.report(detail);
  return context.text(parts, '');
}

/**
 * A label and a value as one clause for a `context.text` parts array, empty
 * along with the label when the value is absent or the empty string, so a
 * missing value never leaves the label's separator behind.
 */
export function labeledClause(
  label: string,
  value: string | null | undefined,
): readonly string[] {
  return value === null || value === undefined || value === ''
    ? []
    : [`${label}${value}`];
}

function indexed<T>(
  values: readonly T[],
  key: (value: T) => string,
  path: string,
  problem: (
    path: readonly (string | number)[],
    detail: ImportIssueDetail,
  ) => void,
): Map<string, T> {
  const result = new Map<string, T>();
  for (const [position, value] of values.entries()) {
    const id = key(value);
    if (result.has(id)) {
      problem([path, position], {
        code: 'duplicate-identifier',
        parameters: { id },
      });
    }
    result.set(id, value);
  }
  return result;
}

function omittedFields(
  source: object,
  used: WeakMap<object, Set<string>>,
  report: (detail: DivergenceDetail, reason: Divergence['reason']) => void,
): void {
  const pending: { value: unknown; path: readonly string[] }[] = [
    { value: source, path: [] },
  ];
  const visited = new WeakSet();
  while (pending.length > 0) {
    const entry = pending.pop();
    if (
      entry === undefined ||
      typeof entry.value !== 'object' ||
      entry.value === null ||
      visited.has(entry.value)
    ) {
      continue;
    }
    visited.add(entry.value);
    if (Array.isArray(entry.value)) {
      entry.value.forEach((value: unknown, index) =>
        pending.push({ value, path: [...entry.path, String(index)] }),
      );
    } else if (isRecord(entry.value)) {
      const selected = used.get(entry.value);
      for (const [key, value] of Object.entries(entry.value)) {
        const path = [...entry.path, key];
        if (selected?.has(key)) {
          pending.push({ value, path });
        } else if (value !== null) {
          report(
            { code: 'field-not-retained', parameters: { path } },
            'unrepresentable',
          );
        }
      }
    }
  }
}
