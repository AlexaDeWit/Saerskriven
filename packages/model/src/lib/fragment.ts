import { Result } from 'effect';
import {
  linkAssumption,
  linkAssumptionToElement,
} from './assumption-operations.js';
import type { Assumption } from './assumptions.js';
import {
  diagramIndexOf,
  locatedDiagram,
  type UnknownElementFailure,
} from './diagram-edits.js';
import type { ThreatCategory } from './categories.js';
import type { Decimals } from './decimals.js';
import { drawnElements, placementOf } from './drawing.js';
import { translatedElement } from './element-geometry.js';
import type { DrawnElement } from './drawn-elements.js';
import type { Element, FlowEndpoint } from './elements.js';
import type { Point } from './geometry.js';
import type { DiagramId, ElementId, ThreatId } from './ids.js';
import { linkMitigation } from './mitigation-operations.js';
import type { Mitigation } from './mitigations.js';
import { OperationFailure } from './operation-failures.js';
import { parseModel, type Model } from './parse.js';
import { withId } from './records.js';
import { elementsById } from './references.js';
import { restrictRelationships } from './relationships.js';
import type { Threat } from './threats.js';
import { linksOf, sameLinks } from './links.js';
import { sameTags, tagsOf } from './tags.js';

/** The failures {@link selectionFragment} can produce. */
export type SelectionFragmentFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownDiagram' | 'UnknownElement' | 'InvalidFragment' }
>;

/** The failure {@link remapFragment} can produce. */
export type RemapFragmentFailure = Extract<
  OperationFailure,
  { _tag: 'InvalidFragment' }
>;

/** The failures {@link insertFragment} can produce. */
export type InsertFragmentFailure = Extract<
  OperationFailure,
  {
    _tag:
      | 'UnknownDiagram'
      | 'InvalidFragment'
      | 'UnknownMitigation'
      | 'UnknownAssumption'
      | 'UnknownThreat'
      | 'UnknownElement';
  }
>;

/**
 * Copies a selection and its flow endpoints, with related records restricted
 * to the copied graph: a threat naming a copied element, a mitigation linking
 * a copied threat, and an assumption linking a copied threat or a copied
 * element. A copied flow end drawn away from an element the diagram does not
 * place is copied free, where it was drawn. A copied threat or assumption
 * leaves its model link behind, since that link belongs to the source model.
 */
export function selectionFragment(
  model: Model,
  diagramId: DiagramId,
  selection: readonly ElementId[],
): Result.Result<Model, SelectionFragmentFailure> {
  return Result.flatMap(locatedDiagram(model, diagramId), (diagram) => {
    const drawn = drawnElements(model, diagram);
    return Result.flatMap(closedSelection(drawn, selection), (included) => {
      const copied = drawn.filter((element) => included.has(element.id));
      const byId = elementsById(model.elements);
      const elements = copied.flatMap((element) => {
        const held = byId.get(element.id);
        return held === undefined
          ? []
          : [freedOutside(restrictRelationships(held, included), included)];
      });
      const threats = model.threats
        .filter((threat) => threat.elements.some((id) => included.has(id)))
        .map((threat) => ({
          ...threat,
          elements: threat.elements.filter((id) => included.has(id)),
          appliesToModel: false,
        }));
      const threatIds = new Set(threats.map((threat) => threat.id));
      return checkedFragment({
        ...model,
        elements,
        diagrams: [{ ...diagram, placements: copied.map(placementOf) }],
        threats,
        mitigations: restrictedLinks(model.mitigations, threatIds),
        assumptions: restrictedAssumptions(
          model.assumptions,
          threatIds,
          included,
        ).map((item) => ({ ...item, appliesToModel: false })),
      });
    });
  });
}

/** The failures {@link diagramShare} can produce. */
export type DiagramShareFailure = Extract<
  OperationFailure,
  { _tag: 'UnknownDiagram' | 'InvalidFragment' }
>;

/**
 * One diagram of a model as a whole model of its own, with counts of what it
 * carries and what it leaves behind. `freedEnds` counts the flow ends drawn
 * away from an element on another diagram, which the model holds as free
 * ends where they were drawn. `modelThreats` and `modelAssumptions` count the
 * records that travel because they apply to the whole model.
 */
export type DiagramShare = {
  readonly model: Model;
  readonly freedEnds: number;
  readonly modelThreats: number;
  readonly modelAssumptions: number;
  readonly left: {
    readonly diagrams: number;
    readonly elements: number;
    readonly threats: number;
    readonly mitigations: number;
    readonly assumptions: number;
  };
};

/**
 * The model `diagramId` names, cut to that one diagram: the elements it
 * places, in the order it places them, as a file of one diagram holds them,
 * each relationship list restricted to them, and a flow end drawn
 * away from an element on another diagram held free where it was drawn. A
 * threat travels when it names an element the diagram places, naming only
 * those, or when it applies to the model. A mitigation travels when it links
 * a threat that travels, and an assumption when it does, links an element the
 * diagram places, or applies to the model, each linking only the threats and
 * elements that travel. The metadata and the last issued threat number travel
 * as they are, and so does every threat number, so a shared threat keeps the
 * number its readers know it by.
 */
export function diagramShare(
  model: Model,
  diagramId: DiagramId,
): Result.Result<DiagramShare, DiagramShareFailure> {
  return Result.flatMap(locatedDiagram(model, diagramId), (diagram) => {
    const kept = new Set<string>(
      diagram.placements.map(({ element }) => element),
    );
    const byId = elementsById(model.elements);
    const placed = diagram.placements.flatMap(({ element }) => {
      const held = byId.get(element);
      return held === undefined ? [] : [held];
    });
    const elements = placed.map((element) =>
      freedOutside(restrictRelationships(element, kept), kept),
    );
    const threats = model.threats
      .filter(
        (threat) =>
          threat.appliesToModel || threat.elements.some((id) => kept.has(id)),
      )
      .map((threat) => ({
        ...threat,
        elements: threat.elements.filter((id) => kept.has(id)),
      }));
    const threatIds = new Set<string>(threats.map((threat) => threat.id));
    const mitigations = restrictedLinks(model.mitigations, threatIds);
    const assumptions = model.assumptions
      .filter(
        (item) =>
          item.appliesToModel ||
          item.threats.some((id) => threatIds.has(id)) ||
          item.elements.some((id) => kept.has(id)),
      )
      .map((item) => ({
        ...item,
        threats: item.threats.filter((id) => threatIds.has(id)),
        elements: item.elements.filter((id) => kept.has(id)),
      }));
    const checked = checkedFragment({
      ...model,
      elements,
      diagrams: [diagram],
      threats,
      mitigations,
      assumptions,
    });
    return Result.map(checked, (shared) => ({
      model: shared,
      freedEnds: placed.reduce(
        (count, element) => count + endsOutside(element, kept),
        0,
      ),
      modelThreats: threats.filter((threat) => threat.appliesToModel).length,
      modelAssumptions: assumptions.filter((item) => item.appliesToModel)
        .length,
      left: {
        diagrams: model.diagrams.length - 1,
        elements: model.elements.length - elements.length,
        threats: model.threats.length - threats.length,
        mitigations: model.mitigations.length - mitigations.length,
        assumptions: model.assumptions.length - assumptions.length,
      },
    }));
  });
}

/**
 * Remaps every ID under a fresh prefix and translates copied geometry, each
 * point it moves stored at `decimals`. A mitigation or assumption of which
 * `target` holds an identical record keeps its id, so {@link insertFragment}
 * links to that record instead of cloning it. So does a threat identical to
 * one `target` holds that applies to the model, which {@link insertFragment}
 * attaches the pasted elements to. Threat numbers stay as copied for
 * {@link insertFragment} to settle.
 */
export function remapFragment(
  fragment: Model,
  prefix: string,
  offset: Point,
  target: Model,
  decimals?: Decimals,
): Result.Result<Model, RemapFragmentFailure> {
  const renamed = (id: string) => prefix + ':' + id;
  const heldMitigation = identicalIn(target.mitigations, sameMitigation);
  const heldAssumption = identicalIn(target.assumptions, sameAssumption);
  const held = new Set<string>(
    fragmentHeldThreats(target, fragment).map(({ id }) => id),
  );
  const renamedThreat = (id: string) => (held.has(id) ? id : renamed(id));
  return checkedFragment({
    ...fragment,
    elements: fragment.elements.map((element) =>
      renamedElement(element, renamed),
    ),
    diagrams: fragment.diagrams.map((diagram) => ({
      ...diagram,
      id: renamed(diagram.id),
      placements: drawnElements(fragment, diagram).map((element) => ({
        ...placementOf(translatedElement(element, offset, decimals)),
        element: renamed(element.id),
      })),
    })),
    threats: fragment.threats.map((item) => ({
      ...item,
      id: renamedThreat(item.id),
      elements: item.elements.map(renamed),
    })),
    mitigations: fragment.mitigations.map((item) => ({
      ...item,
      id: heldMitigation(item) ? item.id : renamed(item.id),
      threats: item.threats.map(renamedThreat),
    })),
    assumptions: fragment.assumptions.map((item) => ({
      ...item,
      id: heldAssumption(item) ? item.id : renamed(item.id),
      threats: item.threats.map(renamedThreat),
      elements: item.elements.map(renamed),
    })),
  });
}

/**
 * Inserts one copied graph atomically. A copied threat identical to one the
 * model holds that applies to the model is not pasted: the held threat takes
 * the pasted elements and changes in nothing else, so a link a copied record
 * holds to it is left behind. Every other copied threat is pasted, with no
 * model link. It keeps its number when no threat in the model holds it, so a
 * cut then paste restores a threat's number, and otherwise takes a new number
 * above the last issued and every kept one, so the last issued number never
 * ends below a pasted number. A copied record identical to one the model
 * holds adds its pasted threat links, and an assumption its pasted element
 * links, to that record, which keeps its own `appliesToModel`. Every other
 * copied record linked to a pasted threat, or an assumption linked to a
 * pasted element, is added as a clone, an assumption with no model link. An
 * element, threat or record ID the model holds, other than an identical
 * one's, refuses the insertion.
 */
export function insertFragment(
  model: Model,
  diagramId: DiagramId,
  fragment: Model,
): Result.Result<Model, InsertFragmentFailure> {
  const target = diagramIndexOf(model, diagramId);
  if (Result.isFailure(target)) {
    return Result.fail(target.failure);
  }
  if (fragment.elements.length === 0) {
    return Result.succeed(model);
  }
  const placements = fragment.diagrams.flatMap((diagram) => diagram.placements);
  const { threats, mitigations, assumptions } = pastedRegister(model, fragment);
  const graph: Model = {
    ...model,
    ...numberedThreats(model, threats),
    elements: [...model.elements, ...fragment.elements],
    diagrams: model.diagrams.map((diagram) =>
      diagram.id === diagramId
        ? { ...diagram, placements: [...diagram.placements, ...placements] }
        : diagram,
    ),
  };
  return Result.flatMap(
    linkedRecords(graph, mitigations.linked, assumptions.linked),
    (withLinks) =>
      checkedFragment({
        ...withLinks,
        mitigations: [...withLinks.mitigations, ...mitigations.cloned],
        assumptions: [
          ...withLinks.assumptions,
          ...assumptions.cloned.map((item) => ({
            ...item,
            appliesToModel: false,
          })),
        ],
      }),
  );
}

/**
 * How many of a remapped fragment's records {@link insertFragment} links to
 * an identical record `model` holds, and how many it adds as clones.
 */
export function fragmentRecordCounts(
  model: Model,
  fragment: Model,
): { readonly linked: number; readonly cloned: number } {
  const { mitigations, assumptions } = pastedRegister(model, fragment);
  return {
    linked: mitigations.linked.length + assumptions.linked.length,
    cloned: mitigations.cloned.length + assumptions.cloned.length,
  };
}

/**
 * The threats of a fragment that `model` holds: each is identical to a
 * threat of `model` that applies to the model, so {@link insertFragment}
 * attaches the pasted elements to that threat in place of pasting this one.
 */
export function fragmentHeldThreats(model: Model, fragment: Model): Threat[] {
  return fragment.threats.filter(heldModelThreat(model));
}

function numberedThreats(
  model: Model,
  { linked, cloned: pasted }: Split<Threat>,
): Pick<Model, 'threats' | 'lastIssuedThreatNumber'> {
  const attachments = new Map(linked.map(({ id, elements }) => [id, elements]));
  const claimed = new Set(model.threats.map(({ number }) => number));
  const renumbered: number[] = [];
  for (const [index, { number }] of pasted.entries()) {
    if (claimed.has(number)) {
      renumbered.push(index);
    } else {
      claimed.add(number);
    }
  }
  const floor = [...claimed].reduce(
    (highest, number) => Math.max(highest, number),
    model.lastIssuedThreatNumber,
  );
  const issued = new Map(
    renumbered.map((index, offset) => [index, floor + offset + 1]),
  );
  return {
    threats: [
      ...model.threats.map((threat) => {
        const elements = attachments.get(threat.id);
        return elements === undefined
          ? threat
          : {
              ...threat,
              elements: elements.reduce<ElementId[]>(
                (attached, id) => withId(attached, id),
                threat.elements,
              ),
            };
      }),
      ...pasted.map((threat, index) => ({
        ...threat,
        number: issued.get(index) ?? threat.number,
        appliesToModel: false,
      })),
    ],
    lastIssuedThreatNumber: floor + renumbered.length,
  };
}

function linkedRecords(
  graph: Model,
  mitigations: readonly Mitigation[],
  assumptions: readonly Assumption[],
): Result.Result<Model, InsertFragmentFailure> {
  const links: ((
    current: Model,
  ) => Result.Result<Model, InsertFragmentFailure>)[] = [
    ...mitigations.flatMap(({ id, threats }) =>
      threats.map(
        (threatId) => (current: Model) => linkMitigation(current, id, threatId),
      ),
    ),
    ...assumptions.flatMap(({ id, threats, elements }) => [
      ...threats.map(
        (threatId) => (current: Model) => linkAssumption(current, id, threatId),
      ),
      ...elements.map(
        (elementId) => (current: Model) =>
          linkAssumptionToElement(current, id, elementId),
      ),
    ]),
  ];
  return links.reduce<Result.Result<Model, InsertFragmentFailure>>(
    (result, link) => Result.flatMap(result, link),
    Result.succeed(graph),
  );
}

function closedSelection(
  elements: readonly DrawnElement[],
  selection: readonly ElementId[],
): Result.Result<Set<ElementId>, UnknownElementFailure> {
  const known = elementsById(elements);
  const included = new Set(selection);
  for (const id of included) {
    const element = known.get(id);
    if (element === undefined) {
      return Result.fail(OperationFailure.UnknownElement({ elementId: id }));
    }
    if (element.kind === 'flow') {
      for (const end of [element.source, element.target]) {
        if (end.kind === 'attached') {
          included.add(end.element);
        }
      }
    }
  }
  for (const element of elements) {
    if (
      element.kind === 'flow' &&
      element.source.kind === 'attached' &&
      element.target.kind === 'attached' &&
      included.has(element.source.element) &&
      included.has(element.target.element)
    ) {
      included.add(element.id);
    }
  }
  return Result.succeed(included);
}

function freedOutside(element: Element, kept: ReadonlySet<string>): Element {
  if (element.kind !== 'flow') {
    return element;
  }
  const freed = (end: FlowEndpoint): FlowEndpoint =>
    end.kind === 'attached' && !kept.has(end.element) ? { kind: 'free' } : end;
  return {
    ...element,
    source: freed(element.source),
    target: freed(element.target),
  };
}

function endsOutside(element: Element, kept: ReadonlySet<string>): number {
  if (element.kind !== 'flow') {
    return 0;
  }
  return [element.source, element.target].filter(
    (end) => end.kind === 'attached' && !kept.has(end.element),
  ).length;
}

function restrictedLinks<Linked extends { readonly threats: ThreatId[] }>(
  records: readonly Linked[],
  threatIds: ReadonlySet<string>,
): Linked[] {
  return records
    .filter((item) => item.threats.some((id) => threatIds.has(id)))
    .map((item) => ({
      ...item,
      threats: item.threats.filter((id) => threatIds.has(id)),
    }));
}

function restrictedAssumptions(
  assumptions: readonly Assumption[],
  threatIds: ReadonlySet<string>,
  elementIds: ReadonlySet<string>,
): Assumption[] {
  return assumptions
    .filter(
      (item) =>
        item.threats.some((id) => threatIds.has(id)) ||
        item.elements.some((id) => elementIds.has(id)),
    )
    .map((item) => ({
      ...item,
      threats: item.threats.filter((id) => threatIds.has(id)),
      elements: item.elements.filter((id) => elementIds.has(id)),
    }));
}

function renamedElement(element: Element, renamed: (id: string) => string) {
  if (element.kind === 'flow') {
    return {
      ...element,
      id: renamed(element.id),
      ...(element.trustBoundaryIds === undefined
        ? {}
        : { trustBoundaryIds: element.trustBoundaryIds.map(renamed) }),
      source:
        element.source.kind === 'attached'
          ? { kind: 'attached', element: renamed(element.source.element) }
          : element.source,
      target:
        element.target.kind === 'attached'
          ? { kind: 'attached', element: renamed(element.target.element) }
          : element.target,
    };
  }
  if (element.kind === 'trust-boundary') {
    return {
      ...element,
      id: renamed(element.id),
      ...(element.containedElements === undefined
        ? {}
        : { containedElements: element.containedElements.map(renamed) }),
      ...(element.crossingFlows === undefined
        ? {}
        : { crossingFlows: element.crossingFlows.map(renamed) }),
    };
  }
  return { ...element, id: renamed(element.id) };
}

type Split<Held> = { readonly linked: Held[]; readonly cloned: Held[] };

function pastedRegister(
  model: Model,
  fragment: Model,
): {
  readonly threats: Split<Threat>;
  readonly mitigations: Split<Mitigation>;
  readonly assumptions: Split<Assumption>;
} {
  const threats = split(fragment.threats, heldModelThreat(model));
  const pasted = new Set(threats.cloned.map(({ id }) => id));
  return {
    threats,
    mitigations: split(
      restrictedLinks(fragment.mitigations, pasted),
      identicalIn(model.mitigations, sameMitigation),
    ),
    assumptions: split(
      restrictedAssumptions(
        fragment.assumptions,
        pasted,
        new Set(fragment.elements.map(({ id }) => id)),
      ),
      identicalIn(model.assumptions, sameAssumption),
    ),
  };
}

function split<Held>(
  copies: readonly Held[],
  identical: (copy: Held) => boolean,
): Split<Held> {
  return {
    linked: copies.filter(identical),
    cloned: copies.filter((copy) => !identical(copy)),
  };
}

function identicalIn<Held extends { readonly id: string }>(
  held: readonly Held[],
  same: (held: Held, copy: Held) => boolean,
): (copy: Held) => boolean {
  const byId = new Map(held.map((record) => [record.id, record]));
  return (copy) => {
    const record = byId.get(copy.id);
    return record !== undefined && same(record, copy);
  };
}

function heldModelThreat(model: Model): (copy: Threat) => boolean {
  return identicalIn(model.threats, sameModelThreat);
}

function sameMitigation(held: Mitigation, copy: Mitigation): boolean {
  return (
    held.title === copy.title &&
    held.prose === copy.prose &&
    held.status === copy.status &&
    sameLinks(linksOf(held), linksOf(copy))
  );
}

function sameAssumption(held: Assumption, copy: Assumption): boolean {
  return (
    held.prose === copy.prose &&
    held.status === copy.status &&
    sameLinks(linksOf(held), linksOf(copy))
  );
}

function sameModelThreat(held: Threat, copy: Threat): boolean {
  return (
    held.appliesToModel &&
    held.number === copy.number &&
    held.title === copy.title &&
    held.description === copy.description &&
    held.severity === copy.severity &&
    held.status === copy.status &&
    sameLinks(linksOf(held), linksOf(copy)) &&
    sameTags(tagsOf(held), tagsOf(copy)) &&
    sameCategory(held.category, copy.category)
  );
}

function sameCategory(held: ThreatCategory, copy: ThreatCategory): boolean {
  return (
    held.methodology === copy.methodology &&
    held.category === copy.category &&
    (held.methodology !== 'custom' ||
      copy.methodology !== 'custom' ||
      held.methodologyName === copy.methodologyName)
  );
}

function checkedFragment(
  input: unknown,
): Result.Result<Model, RemapFragmentFailure> {
  return Result.mapError(parseModel(input), ({ issues }) =>
    OperationFailure.InvalidFragment({ issues }),
  );
}
