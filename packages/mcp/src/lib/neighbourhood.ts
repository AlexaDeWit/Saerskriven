import type { DrawnElement, ElementId } from '@saerskriven/model';
import { Result } from 'effect';
import type { ElementOnDiagram } from './element-rows.js';

/** Why a name picked out no single element. */
export type UnnamedElement = 'none' | 'shared';

/**
 * The element `named` names among `placed`: by its id first, then by its
 * exact name where one element alone carries it.
 */
export function namedElement(
  placed: readonly ElementOnDiagram[],
  named: string,
): Result.Result<ElementOnDiagram, UnnamedElement> {
  const byId = placed.find((one) => one.element.id === named);
  if (byId !== undefined) {
    return Result.succeed(byId);
  }
  const byName = placed.filter((one) => one.element.name === named);
  const [only] = byName;
  if (only !== undefined && byName.length === 1) {
    return Result.succeed(only);
  }
  return Result.fail(byName.length === 0 ? 'none' : 'shared');
}

/** The flows among `placed` with an end on `chosen`, in diagram order. */
export function flowsOf(
  chosen: ElementOnDiagram,
  placed: readonly ElementOnDiagram[],
): ElementOnDiagram[] {
  return placed.filter(
    ({ element }) =>
      element.kind === 'flow' &&
      element.id !== chosen.element.id &&
      endpointsOf(element).includes(chosen.element.id),
  );
}

/**
 * The stores among `placed` that `chosen` or one of `flows` ends on, other
 * than `chosen` itself.
 */
export function storesReached(
  chosen: ElementOnDiagram,
  flows: readonly ElementOnDiagram[],
  placed: readonly ElementOnDiagram[],
): ElementOnDiagram[] {
  const reached = new Set(
    [chosen, ...flows].flatMap((one) => endpointsOf(one.element)),
  );
  return placed.filter(
    ({ element }) =>
      element.kind === 'store' &&
      element.id !== chosen.element.id &&
      reached.has(element.id),
  );
}

/** The elements a flow's ends attach to, source first. None for any other kind. */
export function endpointsOf(element: DrawnElement): readonly ElementId[] {
  return element.kind === 'flow'
    ? [element.source, element.target].flatMap((endpoint) =>
        endpoint.kind === 'free' ? [] : [endpoint.element],
      )
    : [];
}

/**
 * The element a drawn flow end attaches to, whether the diagram places that
 * element or draws the end away from it. None for a free end.
 */
export function endElement(
  end: Extract<DrawnElement, { readonly kind: 'flow' }>['source'],
): ElementId | undefined {
  return end.kind === 'free' ? undefined : end.element;
}
