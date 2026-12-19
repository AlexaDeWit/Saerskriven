import { saerskrivenYamlCodec } from '@saerskriven/formats';
import { parseModel, type Model } from '@saerskriven/model';
import { fixtureOf, repositoryRoot } from '@saerskriven/model/fixtures';
import { Result } from 'effect';
import { readNamed } from './reading.js';
import { treeHolding } from './read-tools.fixtures.js';
import { openWorkspace, type ModelWorkspace } from './workspace.js';

/**
 * Saerskriven's own threat model, the one under `threat-modelling`, as one
 * "system": two diagrams, and the elements, threats and records they carry.
 */
export function ownModel(): Model {
  const workspace = Result.getOrThrow(
    openWorkspace({
      root: repositoryRoot,
      file: 'threat-modelling/saerskriven.yaml',
    }),
  );
  return Result.getOrThrow(readNamed(workspace, undefined)).model;
}

/**
 * `one`, {@link ownModel} by default, copied `systems` times into one model,
 * every id of a copy suffixed with its number and every threat numbered
 * after the copies before it, so the copies share nothing. It stands for a
 * model that holds several systems, which is what grows a read result
 * without bound.
 */
export function largeModel(systems: number, one: Model = ownModel()): Model {
  const ids = new Set<string>([
    ...one.elements.map(({ id }) => id),
    ...one.diagrams.map(({ id }) => id),
    ...one.threats.map(({ id }) => id),
    ...one.mitigations.map(({ id }) => id),
    ...one.assumptions.map(({ id }) => id),
  ]);
  const step = one.lastIssuedThreatNumber;
  const copies = Array.from({ length: systems }, (_, copy) =>
    copied(JSON.parse(JSON.stringify(one)), ids, copy),
  );
  const input = {
    metadata: one.metadata,
    elements: copies.flatMap((copy) => listOf(copy, 'elements')),
    diagrams: copies.flatMap((copy) => listOf(copy, 'diagrams')),
    threats: copies.flatMap((copy, index) =>
      listOf(copy, 'threats').map((threat) => renumbered(threat, index * step)),
    ),
    lastIssuedThreatNumber: step * systems,
    mitigations: copies.flatMap((copy) => listOf(copy, 'mitigations')),
    assumptions: copies.flatMap((copy) => listOf(copy, 'assumptions')),
  };
  return fixtureOf(parseModel(input));
}

/**
 * A workspace whose default model is {@link largeModel} of `systems` copies
 * of `one`.
 */
export function largeModelWorkspace(
  systems: number,
  one: Model = ownModel(),
): ModelWorkspace {
  return treeHolding(
    saerskrivenYamlCodec.write(largeModel(systems, one)).output,
  );
}

function copied(
  value: unknown,
  ids: ReadonlySet<string>,
  copy: number,
): unknown {
  if (typeof value === 'string') {
    return ids.has(value) ? `${value}-s${String(copy)}` : value;
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => copied(item, ids, copy));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        copied(item, ids, copy),
      ]),
    );
  }
  return value;
}

function listOf(copy: unknown, key: string): unknown[] {
  if (typeof copy !== 'object' || copy === null || !(key in copy)) {
    return [];
  }
  const list: unknown = Object.entries(copy).find(
    ([name]) => name === key,
  )?.[1];
  return Array.isArray(list) ? list : [];
}

function renumbered(threat: unknown, by: number): unknown {
  if (typeof threat !== 'object' || threat === null) {
    return threat;
  }
  return Object.fromEntries(
    Object.entries(threat).map(([key, value]) => [
      key,
      key === 'number' && typeof value === 'number' ? value + by : value,
    ]),
  );
}
