import {
  boxHolds,
  layoutDiagram,
  nodeBox,
  placeElements,
  routeFlows,
  type CanvasLayout,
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
import { drawnCrossingsOn } from './boundary-reach.js';
import { drawingChecks, problemsOf } from './drawing-checks.js';
import { boxesOf } from './element-edits.js';
import {
  crossingChange,
  withFittedCurves,
  type KeptCrossings,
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
 * run, `direction` alone where it is given, each time from what the last gave.
 * The one kept loses the fewest of the flows that crossed a curve boundary,
 * then has the fewest drawing problems, counting with them each boundary a
 * flow newly crosses or runs through on its way. Of several, the one that
 * leaves the drawing as it is comes first, then a drawing much shorter on its
 * longer side, then `right`. The layout is then worked out again from the one
 * kept until that changes nothing, so beside a curve the last one can hold more
 * problems than one passed on the way. A diagram past {@link mostTried} placements is
 * laid out once, its curves left as they are.
 */
export function laidOutDiagram(
  model: Model,
  request: LayoutRequest,
): Result.Result<Model, OperationFailure | EditFailure> {
  return Result.flatMap(
    elementsToPlace(model, request.diagram, request),
    (named): Result.Result<Model, OperationFailure | EditFailure> => {
      const diagram = model.diagrams.find(({ id }) => id === request.diagram);
      if (diagram === undefined) {
        return Result.succeed(model);
      }
      return diagram.placements.length > mostTried
        ? drawnWith(
            model,
            diagram,
            named,
            placeElements(diagram, model, {
              ...named,
              direction: request.direction,
            }),
          )
        : settledLayout(model, diagram, named, request.direction);
    },
  );
}

const layoutRounds = 3;

const settlingRounds = 8;

const mostTried = 100;

const muchShorter = 0.75;

type Named = {
  readonly elements: ReadonlySet<ElementId> | undefined;
  readonly pinned: ReadonlySet<ElementId>;
  readonly contain: ReadonlyMap<ElementId, ReadonlySet<ElementId>>;
};

type Outcome = Result.Result<Model, OperationFailure | EditFailure>;

type Candidate = {
  readonly boxes: ReadonlyMap<ElementId, ElementBox>;
  readonly outcome: Outcome;
  readonly lost: number;
  readonly problems: number;
  readonly still: boolean;
  readonly longerSide: number;
};

type Best = Candidate & { readonly settled: boolean };

/**
 * The best layout, laid out again until running it once more changes nothing.
 * Where the rounds come back to a drawing they gave before, the best of those
 * they go around is kept, so a second call that goes around them keeps it too.
 */
function settledLayout(
  model: Model,
  diagram: Diagram,
  named: Named,
  direction: LayoutDirection | undefined,
): Outcome {
  let best = bestLayout(model, diagram, named, direction);
  const given = new Map<string, Candidate>();
  while (!best.settled && given.size < settlingRounds) {
    if (Result.isFailure(best.outcome)) {
      break;
    }
    const laid = best.outcome.success;
    const drawn = drawnOn(laid, diagram);
    const key = JSON.stringify(drawn.placements);
    if (given.has(key)) {
      return bestOf([...given].slice([...given.keys()].indexOf(key))).outcome;
    }
    given.set(key, best);
    best = bestLayout(laid, drawn, named, direction);
  }
  return best.outcome;
}

function bestOf(given: readonly (readonly [string, Candidate])[]): Candidate {
  return given.reduce(([key, one], [otherKey, other]) => {
    const worse = worseBy(one, other);
    return worse < 0 || (worse === 0 && key < otherKey)
      ? [key, one]
      : [otherKey, other];
  })[1];
}

function bestLayout(
  model: Model,
  diagram: Diagram,
  named: Named,
  direction: LayoutDirection | undefined,
): Best {
  const kept: KeptCrossings = {
    curves: drawnCrossingsOn(layoutDiagram(diagram, model)).curves,
    uncounted: flowsOf(model, named.contain),
  };
  const along = (way: LayoutDirection): Best =>
    bestAlong(model, diagram, named, kept, way);
  if (direction !== undefined) {
    return along(direction);
  }
  const right = along('right');
  const down = along('down');
  const worse = worseBy(down, right);
  return worse < 0 ||
    (worse === 0 &&
      !right.still &&
      (down.still || down.longerSide < right.longerSide * muchShorter))
    ? down
    : right;
}

function bestAlong(
  model: Model,
  diagram: Diagram,
  named: Named,
  kept: KeptCrossings,
  direction: LayoutDirection,
): Best {
  const plain = candidateOf(model, diagram, named, kept, direction);
  if (isClean(plain)) {
    return { ...plain, settled: plain.still || kept.curves.size === 0 };
  }
  let best = plain;
  let last = plain;
  for (let round = 1; round < layoutRounds && !isClean(best); round += 1) {
    last = candidateOf(model, diagram, named, kept, direction, last.boxes);
    const worse = worseBy(last, best);
    if (worse < 0 || (worse === 0 && last.still && !best.still)) {
      best = last;
    }
  }
  return { ...best, settled: best.still };
}

function isClean({ lost, problems }: Candidate): boolean {
  return lost === 0 && problems === 0;
}

function worseBy(one: Candidate, other: Candidate): number {
  return one.lost - other.lost || one.problems - other.problems || 0;
}

function flowsOf(
  model: Model,
  contain: Named['contain'],
): ReadonlySet<ElementId> {
  const moved = new Set([...contain.values()].flatMap((held) => [...held]));
  return new Set(
    model.elements.flatMap((element) =>
      element.kind === 'flow' &&
      [element.source, element.target].some(
        (end) => end.kind === 'attached' && moved.has(end.element),
      )
        ? [element.id]
        : [],
    ),
  );
}

function candidateOf(
  model: Model,
  diagram: Diagram,
  named: Named,
  kept: KeptCrossings,
  direction: LayoutDirection,
  after?: ReadonlyMap<ElementId, ElementBox>,
): Candidate {
  const boxes = placeElements(diagram, model, { ...named, direction, after });
  const outcome = Result.map(drawnWith(model, diagram, named, boxes), (laid) =>
    named.elements === undefined
      ? withFittedCurves(laid, drawnOn(laid, diagram), kept)
      : laid,
  );
  if (Result.isFailure(outcome)) {
    const none = Number.MAX_SAFE_INTEGER;
    return {
      boxes,
      outcome,
      lost: none,
      problems: none,
      still: false,
      longerSide: none,
    };
  }
  const drawn = drawnOn(outcome.success, diagram);
  const layout = layoutDiagram(drawn, outcome.success);
  const { curves, passing } = drawnCrossingsOn(layout);
  const { lost, gained } = crossingChange(curves, kept);
  return {
    boxes,
    outcome,
    lost,
    problems:
      gained +
      passing +
      problemsOf(drawingChecks({ ...outcome.success, diagrams: [drawn] }))
        .length,
    still: sameDrawing(diagram, drawn),
    longerSide: longerSideOf(layout),
  };
}

function longerSideOf({ nodes }: CanvasLayout): number {
  const boxes = nodes.map(nodeBox);
  return Math.max(
    Math.max(...boxes.map(({ maxX }) => maxX)) -
      Math.min(...boxes.map(({ minX }) => minX)),
    Math.max(...boxes.map(({ maxY }) => maxY)) -
      Math.min(...boxes.map(({ minY }) => minY)),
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
  { elements, contain }: Named,
  boxes: ReadonlyMap<ElementId, ElementBox>,
): Outcome {
  return Result.flatMap(
    Result.flatMap(setElementBoxes(model, diagram.id, boxes), (placed) =>
      holdingAll(placed, diagram.id, contain),
    ),
    (placed): Result.Result<Model, OperationFailure> =>
      elements === undefined
        ? routed(placed, diagram.id, {})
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
