import type { Element } from './elements.js';
import type { Model } from './parse.js';

/** The registers {@link compareModels} matches records in, by id. */
export const comparedRegisters = [
  'element',
  'threat',
  'mitigation',
  'assumption',
] as const;

/** One of {@link comparedRegisters}. */
export type ComparedRegister = (typeof comparedRegisters)[number];

/** Every field {@link compareModels} compares, in any register. */
export const comparedFieldNames = [
  'kind',
  'name',
  'title',
  'description',
  'text',
  'prose',
  'category',
  'severity',
  'status',
  'providesAuthentication',
  'handlesCardPayment',
  'handlesGoodsOrServices',
  'isWebApplication',
  'privilegeLevel',
  'isALog',
  'isEncrypted',
  'isSigned',
  'storesCredentials',
  'storesInventory',
  'protocol',
  'isPublicNetwork',
  'trustBoundaryIds',
  'containedElements',
  'crossingFlows',
  'elements',
  'threats',
  'links',
  'tags',
] as const;

/** One of {@link comparedFieldNames}. */
export type ComparedField = (typeof comparedFieldNames)[number];

/**
 * One field two records of the same id disagree on: its value in the first
 * model and in the second, undefined where that record does not record it.
 * A list of ids holds only the ids both models hold, sorted.
 */
export type FieldDifference = {
  readonly field: ComparedField;
  readonly first: unknown;
  readonly second: unknown;
};

/** A record both models hold under one id, and the fields they disagree on. */
export type RecordDifference = {
  readonly register: ComparedRegister;
  readonly id: string;
  readonly fields: readonly FieldDifference[];
};

/**
 * What two models say differently about the records they share: how many
 * records of each register both hold under one id, and those of them that
 * disagree, in the first model's order.
 */
export type ModelComparison = {
  readonly shared: number;
  readonly differences: readonly RecordDifference[];
};

const comparedFields: Readonly<
  Record<ComparedRegister, readonly ComparedField[]>
> = {
  element: [
    'kind',
    'name',
    'description',
    'text',
    'providesAuthentication',
    'handlesCardPayment',
    'handlesGoodsOrServices',
    'isWebApplication',
    'privilegeLevel',
    'isALog',
    'isEncrypted',
    'isSigned',
    'storesCredentials',
    'storesInventory',
    'protocol',
    'isPublicNetwork',
    'trustBoundaryIds',
    'containedElements',
    'crossingFlows',
    'links',
    'tags',
  ],
  threat: [
    'title',
    'description',
    'category',
    'severity',
    'status',
    'elements',
    'links',
    'tags',
  ],
  mitigation: ['title', 'prose', 'status', 'threats', 'links'],
  assumption: ['prose', 'status', 'threats', 'elements', 'links'],
};

const idLists: Readonly<Partial<Record<ComparedField, 'element' | 'threat'>>> =
  {
    trustBoundaryIds: 'element',
    containedElements: 'element',
    crossingFlows: 'element',
    elements: 'element',
    threats: 'threat',
  };

/**
 * The records two models hold under the same id in the same register, and
 * the fields on which they disagree. Elements are compared on their kind,
 * name, description, note text, security facts, relationship lists, links
 * and tags, threats on their title, description, category, severity, status,
 * elements, links and tags, mitigations on their title, prose, status, threats
 * and links, and assumptions on their prose, status, threats, elements and
 * links, a record holding no links or tags matching one holding an empty
 * list, and tags compared as a set. Nothing else
 * is compared: not geometry or accents, which are each diagram's, not a
 * threat's number, which each model issues itself, not a flow's ends or
 * direction, and not scope or whether a record applies to the model, which
 * each side decides for itself. A list of ids is compared as a set and only on the ids both
 * models hold, since a record the other model does not hold is not a
 * disagreement about the record that names it, so a list left with no
 * shared id matches one that is not recorded. A record only one model holds
 * is not reported: the two models describe two sides of one system, and
 * each holds what the other need not.
 */
export function compareModels(first: Model, second: Model): ModelComparison {
  const both = {
    element: heldInBoth(first.elements, second.elements),
    threat: heldInBoth(first.threats, second.threats),
  };
  const registers = [
    compared('element', first.elements, second.elements, both),
    compared('threat', first.threats, second.threats, both),
    compared('mitigation', first.mitigations, second.mitigations, both),
    compared('assumption', first.assumptions, second.assumptions, both),
  ];
  return {
    shared: registers.reduce((total, { shared }) => total + shared, 0),
    differences: registers.flatMap(({ differences }) => differences),
  };
}

type Shared = Readonly<Record<'element' | 'threat', ReadonlySet<string>>>;

type Identified = { readonly id: string };

function heldInBoth(
  first: readonly Identified[],
  second: readonly Identified[],
): ReadonlySet<string> {
  const other = new Set(second.map(({ id }) => id));
  return new Set(first.map(({ id }) => id).filter((id) => other.has(id)));
}

function compared(
  register: ComparedRegister,
  first: readonly (Identified | Element)[],
  second: readonly (Identified | Element)[],
  shared: Shared,
): ModelComparison {
  const others = new Map(second.map((record) => [record.id, record]));
  const pairs = first.flatMap((record) => {
    const other = others.get(record.id);
    return other === undefined ? [] : [[record, other] as const];
  });
  return {
    shared: pairs.length,
    differences: pairs.flatMap(([record, other]) => {
      const fields = differingFields(register, record, other, shared);
      return fields.length === 0 ? [] : [{ register, id: record.id, fields }];
    }),
  };
}

function differingFields(
  register: ComparedRegister,
  first: object,
  second: object,
  shared: Shared,
): FieldDifference[] {
  const left = new Map<string, unknown>(Object.entries(first));
  const right = new Map<string, unknown>(Object.entries(second));
  return comparedFields[register].flatMap((field) => {
    const held = idLists[field];
    const firstValue = comparable(heldValue(left, field), held, shared);
    const secondValue = comparable(heldValue(right, field), held, shared);
    const agree =
      canonical(firstValue) === canonical(secondValue) ||
      (held !== undefined && noIds(firstValue) && noIds(secondValue));
    return agree ? [] : [{ field, first: firstValue, second: secondValue }];
  });
}

function heldValue(
  fields: ReadonlyMap<string, unknown>,
  field: ComparedField,
): unknown {
  const value = fields.get(field);
  if (field === 'tags') {
    const tags = Array.isArray(value) ? [...new Set(value.map(String))] : [];
    tags.sort();
    return tags;
  }
  return field === 'links' && value === undefined ? [] : value;
}

function comparable(
  value: unknown,
  held: 'element' | 'threat' | undefined,
  shared: Shared,
): unknown {
  if (held === undefined || !Array.isArray(value)) {
    return value;
  }
  const ids = [
    ...new Set(
      value.filter(
        (id): id is string => typeof id === 'string' && shared[held].has(id),
      ),
    ),
  ];
  ids.sort();
  return ids;
}

function noIds(value: unknown): boolean {
  return value === undefined || (Array.isArray(value) && value.length === 0);
}

function canonical(value: unknown): string {
  return (
    JSON.stringify(value, (_key, held: unknown) =>
      held !== null && typeof held === 'object' && !Array.isArray(held)
        ? Object.fromEntries(sortedEntries(held))
        : held,
    ) ?? 'undefined'
  );
}

function sortedEntries(value: object): [string, unknown][] {
  const entries: [string, unknown][] = Object.entries(value);
  entries.sort(([left], [right]) => (left < right ? -1 : 1));
  return entries;
}
