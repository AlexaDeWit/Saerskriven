import {
  boxHolds,
  nodeBox,
  placeElements,
  routeFlows,
  type LayoutDirection,
} from '@saerskriven/canvas';
import {
  drawnElements,
  elementsToPlace,
  flowsToRoute,
  setElementBoxes,
  setFlowRoutes,
  type Diagram,
  type DiagramId,
  type ElementBox,
  type ElementId,
  type Model,
  type OperationFailure,
} from '@saerskriven/model';
import { Result } from 'effect';
import { drawingChecks, problemsOf } from './drawing-checks.js';
import { boxesOf } from './element-edits.js';
import {
  curveCrossings,
  withFittedCurves,
  type CurveCrossings,
} from './fitted-curves.js';
import { EditFailure } from './operation-failure.js';
import { routedAround } from './partial-routes.js';

/** What a layout of one diagram is asked for, as `lay_out_diagram` takes it. */
export type LayoutRequest = {
  readonly diagram: DiagramId;
  readonly direction?: LayoutDirection | undefined;
} & Parameters<typeof elementsToPlace>[2];

/** `model` with the flows `named` names on one diagram, or all of them, routed at right angles. */
export function routed(
  model: Model,
  diagramId: DiagramId,
  named: Parameters<typeof flowsToRoute>[2],
): Result.Result<Model, OperationFailure> {
  return Result.flatMap(
    flowsToRoute(model, diagramId, named),
    (flows): Result.Result<Model, OperationFailure> => {
      const diagram = model.diagrams.find(({ id }) => id === diagramId);
      return diagram === undefined
        ? Result.succeed(model)
        : setFlowRoutes(model, diagram.id, routeFlows(diagram, model, flows));
    },
  );
}

/**
 * `model` with one diagram laid out as `request` says and its flows routed. A
 * layout is worked out up to {@link layoutRounds} times each way the flows may
 * run, `direction` alone where it is given, each time from what the last gave,
 * until one leaves no drawing problem. The one with the fewest is kept, and of
 * several the one that leaves the drawing as it is, else the first.
 */
export function laidOutDiagram(
  model: Model,
  request: LayoutRequest,
): Result.Result<Model, OperationFailure | EditFailure> {
  return Result.flatMap(
    elementsToPlace(model, request.diagram, request),
    (named): Result.Result<Model, OperationFailure | EditFailure> => {
      const diagram = model.diagrams.find(({ id }) => id === request.diagram);
      return diagram === undefined
        ? Result.succeed(model)
        : settledLayout(
            model,
            diagram,
            { ...named, crossed: curveCrossings(model, diagram) },
            request.direction,
          );
    },
  );
}

const layoutRounds = 3;

const settlingRounds = 8;

const mostTried = 150;

type Named = {
  readonly elements: ReadonlySet<ElementId> | undefined;
  readonly pinned: ReadonlySet<ElementId>;
  readonly contain: ReadonlyMap<ElementId, ReadonlySet<ElementId>>;
};

type Asked = Named & { readonly crossed: CurveCrossings };

type Outcome = Result.Result<Model, OperationFailure | EditFailure>;

type Candidate = {
  readonly boxes: ReadonlyMap<ElementId, ElementBox>;
  readonly outcome: Outcome;
  readonly lost: number;
  readonly problems: number;
  readonly still: boolean;
};

function settledLayout(
  model: Model,
  diagram: Diagram,
  named: Asked,
  direction: LayoutDirection | undefined,
): Outcome {
  let settled = bestLayout(model, diagram, named, direction);
  const given = new Map<string, Candidate>();
  while (!settled.still && !settled.clean && given.size < settlingRounds) {
    if (Result.isFailure(settled.outcome)) {
      break;
    }
    const laid = settled.outcome.success;
    const drawn = drawnOn(laid, diagram);
    const key = JSON.stringify(drawn.placements);
    if (given.has(key)) {
      return bestOf([...given].slice([...given.keys()].indexOf(key))).outcome;
    }
    given.set(key, settled);
    settled = bestLayout(laid, drawn, named, direction);
  }
  return settled.outcome;
}

function bestOf(given: readonly (readonly [string, Candidate])[]): Candidate {
  return given.reduce(([key, one], [otherKey, other]) => {
    const fewer = one.lost - other.lost || one.problems - other.problems;
    return fewer < 0 || (fewer === 0 && key < otherKey)
      ? [key, one]
      : [otherKey, other];
  })[1];
}

function bestLayout(
  model: Model,
  diagram: Diagram,
  named: Asked,
  direction: LayoutDirection | undefined,
): Candidate & { readonly clean: boolean } {
  const [first, other] =
    direction === undefined ? (['right', 'down'] as const) : [direction];
  const plain = candidateOf(model, diagram, named, first);
  if (isClean(plain) || diagram.placements.length > mostTried) {
    return { ...plain, clean: !hasCurve(model, diagram) };
  }
  let best = plain;
  for (const way of other === undefined ? [first] : [first, other]) {
    let last = way === first ? plain : undefined;
    for (
      let round = last === undefined ? 0 : 1;
      round < layoutRounds;
      round += 1
    ) {
      last = candidateOf(model, diagram, named, way, last?.boxes);
      if (isBetter(last, best)) {
        best = last;
      }
      if (isClean(best)) {
        return { ...best, clean: false };
      }
    }
  }
  return { ...best, clean: false };
}

function isClean({ lost, problems }: Candidate): boolean {
  return lost === 0 && problems === 0;
}

function isBetter(one: Candidate, other: Candidate): boolean {
  const fewer = one.lost - other.lost || one.problems - other.problems;
  return fewer < 0 || (fewer === 0 && one.still && !other.still);
}

function candidateOf(
  model: Model,
  diagram: Diagram,
  named: Asked,
  direction: LayoutDirection,
  after?: ReadonlyMap<ElementId, ElementBox>,
): Candidate {
  const boxes = placeElements(diagram, model, { ...named, direction, after });
  const outcome = drawnWith(model, diagram, named, boxes);
  if (Result.isFailure(outcome)) {
    const none = Number.POSITIVE_INFINITY;
    return { boxes, outcome, lost: none, problems: none, still: false };
  }
  const drawn = drawnOn(outcome.success, diagram);
  const crosses = curveCrossings(outcome.success, drawn);
  return {
    boxes,
    outcome,
    lost: [...named.crossed].flatMap(([curve, flows]) =>
      [...flows].filter((flow) => crosses.get(curve)?.has(flow) !== true),
    ).length,
    problems: problemsOf(
      drawingChecks({ ...outcome.success, diagrams: [drawn] }),
    ).length,
    still: sameDrawing(diagram, drawn),
  };
}

function hasCurve(model: Model, diagram: Diagram): boolean {
  return drawnElements(model, diagram).some(
    (drawn) => drawn.kind === 'trust-boundary' && drawn.shape.kind === 'curve',
  );
}

function drawnOn(model: Model, diagram: Diagram): Diagram {
  return model.diagrams.find(({ id }) => id === diagram.id) ?? diagram;
}

function sameDrawing(one: Diagram, other: Diagram): boolean {
  return JSON.stringify(one.placements) === JSON.stringify(other.placements);
}

function drawnWith(
  model: Model,
  diagram: Diagram,
  { elements, contain, crossed }: Asked,
  boxes: ReadonlyMap<ElementId, ElementBox>,
): Outcome {
  return Result.flatMap(
    Result.flatMap(setElementBoxes(model, diagram.id, boxes), (placed) =>
      holdingAll(placed, diagram.id, contain),
    ),
    (placed): Result.Result<Model, OperationFailure> =>
      elements === undefined
        ? Result.map(routed(placed, diagram.id, {}), (laid) =>
            withFittedCurves(laid, drawnOn(laid, diagram), crossed),
          )
        : routedAround(
            diagram,
            placed,
            drawnOn(placed, diagram),
            new Set([
              ...elements,
              ...[...contain.values()].flatMap((held) => [...held]),
            ]),
          ),
  );
}

function holdingAll(
  model: Model,
  diagramId: DiagramId,
  contain: ReadonlyMap<ElementId, ReadonlySet<ElementId>>,
): Result.Result<Model, EditFailure> {
  const boxes = new Map(
    model.diagrams
      .filter(({ id }) => id === diagramId)
      .flatMap((diagram) => drawnElements(model, diagram))
      .flatMap((drawn) =>
        boxesOf(drawn).map((box) => [drawn.id, box] as const),
      ),
  );
  for (const [boundary, elements] of contain) {
    const outer = boxes.get(boundary);
    const left = [...elements].filter((element) => {
      const inner = boxes.get(element);
      return (
        element === boundary ||
        outer === undefined ||
        inner === undefined ||
        !boxHolds(nodeBox(outer), nodeBox(inner))
      );
    });
    if (left.length > 0) {
      return Result.fail(
        EditFailure.NotContained({ boundary, elements: left }),
      );
    }
  }
  return Result.succeed(model);
}
