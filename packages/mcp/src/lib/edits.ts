import {
  boxHolds,
  edgePoints,
  layoutDiagram,
  nodeBox,
  placeElements,
  routeFlows,
} from '@saerskriven/canvas';
import {
  OperationFailure,
  acceptedTextSchema,
  accentSchema,
  addDiagram,
  addElement,
  addRelationship,
  assumptionIdSchema,
  boundaryShapeSchema,
  diagramIdSchema,
  diagramsNamed,
  diagramsOf,
  droppedRecords,
  droppedThreats,
  drawnElements,
  editNote,
  elementDetailsChangeSchema,
  elementIdSchema,
  elementsToPlace,
  flowsToRoute,
  givenTagsSchema,
  mergeElements,
  mergeOutcome,
  modelMetadataChangeSchema,
  moveElement,
  placeElement,
  placementAsElsewhere,
  pointSchema,
  reconnectFlow,
  removeDiagram,
  removeElement,
  removeRelationship,
  renameDiagram,
  renameElement,
  resizeElement,
  reverseFlow,
  setAccent,
  setBoundaryShape,
  setElementBoxes,
  setFlowDirection,
  setFlowEndPosition,
  setFlowRoutes,
  setFlowWaypoints,
  setModelMetadata,
  setElementDetails,
  setElementProperties,
  unresolvedReferences,
  withinGeometryLimits,
  sideSchema,
  sizeSchema,
  threatIdSchema,
  unplaceElement,
  waypointsSchema,
  type DiagramId,
  type ElementId,
  type Model,
  type ParseIssue,
  type RecordReference,
  type Threat,
  type Placement,
} from '@saerskriven/model';
import { Result } from 'effect';
import { z } from 'zod';
import {
  addedElement,
  addedElementSchema,
  boxesOf,
  consistentPropertyEdit,
  editedProperties,
  placementEditSchema,
  placementFor,
  propertyEditSchema,
  type AutoPlace,
} from './element-edits.js';
import { flowEndSchema } from './element-rows.js';
import {
  EditFailure,
  describeEditRefusal,
  unappliedEdit,
  type ReferenceHolder,
} from './operation-failure.js';
import { routedAround } from './partial-routes.js';
import {
  applyRegisterEdit,
  isRegisterEdit,
  registerEditSchemas,
} from './register-edits.js';

const noAccent = 'none';

const elementEditSchema = z.object({
  element: elementIdSchema,
});

const relationshipEditSchema = elementEditSchema.extend({
  list: z.enum(['containedElements', 'crossingFlows', 'trustBoundaryIds']),
  related: elementIdSchema,
});

const diagramEditSchema = z.object({
  diagram: diagramIdSchema,
});

const onDiagramSchema = z.object({
  diagram: diagramIdSchema.optional(),
});

const drawnEditSchema = elementEditSchema.extend(onDiagramSchema.shape);

/**
 * The edits a `saer_change` batch comes to. `add_*` and `replace_*` edits take
 * whole records. Every other edit changes only what it names. The threat,
 * mitigation and assumption variants are {@link registerEditSchemas}.
 */
export const modelEditSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('add_element'),
    diagram: diagramIdSchema,
    element: addedElementSchema,
  }),
  elementEditSchema
    .extend(propertyEditSchema.shape)
    .extend({
      op: z.literal('set_element_properties'),
    })
    .refine(consistentPropertyEdit, {
      message:
        'Unset fields must belong to the element kind and cannot also have a value.',
    }),
  relationshipEditSchema.extend({ op: z.literal('add_relationship') }),
  relationshipEditSchema.extend({ op: z.literal('remove_relationship') }),
  elementEditSchema.extend({ op: z.literal('remove_element') }),
  placementEditSchema.extend({ op: z.literal('place_element') }),
  elementEditSchema.extend({
    op: z.literal('unplace_element'),
    diagram: diagramIdSchema,
  }),
  elementEditSchema.extend({
    op: z.literal('merge_elements'),
    element: elementIdSchema,
    into: elementIdSchema,
  }),
  drawnEditSchema
    .extend({
      op: z.literal('move_element'),
      position: pointSchema
        .optional()
        .describe('Where its top left corner goes: a box alone.'),
      offset: pointSchema
        .optional()
        .describe('How far to move it from where it is: any element.'),
    })
    .refine(
      ({ position, offset }) =>
        (position === undefined) !== (offset === undefined),
      { message: 'Give either `position` or `offset`.' },
    ),
  drawnEditSchema.extend({
    op: z.literal('resize_element'),
    size: sizeSchema,
  }),
  drawnEditSchema.extend({
    op: z.literal('set_boundary_shape'),
    shape: boundaryShapeSchema,
  }),
  elementEditSchema.extend({
    op: z.literal('rename_element'),
    name: acceptedTextSchema,
  }),
  elementEditSchema.extend({
    op: z.literal('edit_note'),
    text: acceptedTextSchema,
  }),
  elementEditSchema.extend(elementDetailsChangeSchema.shape).extend({
    op: z.literal('set_element_details'),
    tags: givenTagsSchema.optional(),
  }),
  onDiagramSchema.extend({
    op: z.literal('set_accent'),
    elements: z.array(elementIdSchema).min(1),
    accent: z.union([accentSchema, z.literal(noAccent)]),
  }),
  drawnEditSchema.extend({
    op: z.literal('set_flow_waypoints'),
    waypoints: waypointsSchema,
  }),
  elementEditSchema.extend({
    op: z.literal('set_flow_direction'),
    bidirectional: z.boolean(),
  }),
  drawnEditSchema.extend({
    op: z.literal('reconnect_flow'),
    diagram: onDiagramSchema.shape.diagram,
    side: flowEndSchema,
    endpoint: elementIdSchema,
    anchor: sideSchema.optional(),
  }),
  drawnEditSchema.extend({
    op: z.literal('set_flow_end_position'),
    side: flowEndSchema,
    position: pointSchema,
  }),
  elementEditSchema.extend({ op: z.literal('reverse_flow') }),
  diagramEditSchema.extend({
    op: z.literal('route_flows'),
    elements: z.array(elementIdSchema).min(1).optional(),
    flows: z.array(elementIdSchema).min(1).optional(),
  }),
  diagramEditSchema.extend({
    op: z.literal('lay_out_diagram'),
    elements: z.array(elementIdSchema).min(1).optional(),
    pinned: z.array(elementIdSchema).min(1).optional(),
    contain: z
      .array(
        z.object({
          boundary: elementIdSchema,
          elements: z.array(elementIdSchema).min(1),
        }),
      )
      .min(1)
      .optional(),
    direction: z.enum(['right', 'down']).optional(),
  }),
  ...registerEditSchemas,
  z.object({
    op: z.literal('add_diagram'),
    diagram: diagramIdSchema,
    title: acceptedTextSchema,
  }),
  diagramEditSchema.extend({
    op: z.literal('rename_diagram'),
    title: acceptedTextSchema,
  }),
  diagramEditSchema.extend({ op: z.literal('remove_diagram') }),
  modelMetadataChangeSchema.extend({ op: z.literal('set_model_metadata') }),
]);

/** One edit of a batch. */
export type ModelEdit = z.infer<typeof modelEditSchema>;

/** Which edit of a batch the server or the model refused, and why. */
export type RefusedEdit = {
  readonly index: number;
  readonly failure: OperationFailure | EditFailure;
};

/** What one `merge_elements` edit of a batch moved onto the element it kept, and dropped. */
export const mergeReportSchema = z.object({
  element: elementIdSchema.describe(
    'The element merged, which the model no longer holds.',
  ),
  into: elementIdSchema.describe(
    'The element it merged into, which kept its id, name, details and properties.',
  ),
  movedOn: z
    .array(diagramIdSchema)
    .describe(
      'The diagrams whose drawing of `element` became the drawing of `into`, with its geometry and accent.',
    ),
  droppedOn: z
    .array(diagramIdSchema)
    .describe(
      'The diagrams that already drew `into`, where the drawing of `element` was dropped and its flows there attach to `into`.',
    ),
  threats: z
    .array(threatIdSchema)
    .describe('The threats attached to `element`, which attach to `into`.'),
  assumptions: z
    .array(assumptionIdSchema)
    .describe('The assumptions linking `element`, which link `into`.'),
  flows: z
    .array(elementIdSchema)
    .describe(
      'The flows with an end attached to `element`, which attach to `into`.',
    ),
});

/** What one `merge_elements` edit moved and dropped. */
export type MergeReport = z.infer<typeof mergeReportSchema>;

/**
 * A batch applied: the model it produced, the records and threats it culled,
 * the threats it created that the model still holds, and what each merge of it
 * moved and dropped.
 */
export type AppliedBatch = {
  readonly model: Model;
  readonly culled: readonly RecordReference[];
  readonly culledThreats: readonly Threat[];
  readonly newThreats: readonly Threat[];
  readonly merged: readonly MergeReport[];
};

/**
 * One step of a batch: the edits it makes, worked out from the model as the
 * steps before it left it, so a step can patch a record an earlier step
 * added. A refusal is the step's own.
 */
export type EditStep = (
  model: Model,
) => Result.Result<readonly ModelEdit[], OperationFailure | EditFailure>;

/**
 * Applies a batch in order, each step expanded against the model the steps
 * before it produced, and returns its first refusal under the index of its
 * step, whichever of the step's edits was refused. An edit may store
 * an id that names something a later edit of the batch adds: whether each
 * stored id names something is checked once the last edit has run, and a
 * reference that still names nothing refuses the batch at the edit that
 * stored it (`UnresolvedReference`). Every other check runs at its edit.
 * `culled` names, once each, every record an edit other than
 * `remove_mitigation` or `remove_assumption` took out of the model, and
 * `culledThreats` every threat an edit other than `remove_threat` did, in
 * both cases where the model the batch started from held it. `merged`
 * reports each `merge_elements` edit in order, read from the model the edit
 * applied to. The caller owns file writes.
 */
export function applySteps(
  model: Model,
  steps: readonly EditStep[],
): Result.Result<AppliedBatch, RefusedEdit> {
  const heldRecords = new Set([
    ...model.mitigations.map(({ id }) => recordKey({ kind: 'mitigation', id })),
    ...model.assumptions.map(({ id }) => recordKey({ kind: 'assumption', id })),
  ]);
  const heldThreats = new Set<string>(model.threats.map(({ id }) => id));
  const heldNumbers = new Set(model.threats.map(({ number }) => number));
  return Result.flatMap(
    steps.reduce<Result.Result<RunningBatch, RefusedEdit>>(
      (carried, step, index) =>
        Result.flatMap(carried, (batch) =>
          Result.flatMap(
            Result.mapError(step(batch.model), (failure) => ({
              index,
              failure,
            })),
            (edits) =>
              edits.reduce<Result.Result<RunningBatch, RefusedEdit>>(
                (within, edit) =>
                  Result.flatMap(within, (running) =>
                    appliedTo(running, edit, index),
                  ),
                Result.succeed(batch),
              ),
          ),
        ),
      Result.succeed({
        model,
        culled: [],
        culledThreats: [],
        merged: [],
        stored: new Map(),
      }),
    ),
    (batch) => {
      const unresolved = firstUnresolved(batch);
      return unresolved === undefined
        ? Result.succeed({
            model: batch.model,
            culled: firstOfEach(batch.culled, recordKey, heldRecords),
            culledThreats: firstOfEach(
              batch.culledThreats,
              (threat) => threat.id,
              heldThreats,
            ),
            newThreats: batch.model.threats.filter(
              ({ number }) => !heldNumbers.has(number),
            ),
            merged: batch.merged,
          })
        : Result.fail(unresolved);
    },
  );
}

function appliedTo(
  batch: RunningBatch,
  edit: ModelEdit,
  index: number,
): Result.Result<RunningBatch, RefusedEdit> {
  const applied = Result.flatMap(applyEdit(batch.model, edit), (next) =>
    withinLimits(batch.model, next),
  );
  return Result.mapBoth(applied, {
    onFailure: (failure) => ({ index, failure }),
    onSuccess: (next) => ({
      model: next,
      culled: [
        ...batch.culled,
        ...(isRecordRemoval(edit) ? [] : droppedRecords(batch.model, next)),
      ],
      culledThreats: [
        ...batch.culledThreats,
        ...(edit.op === 'remove_threat'
          ? []
          : droppedThreats(batch.model, next)),
      ],
      merged:
        edit.op === 'merge_elements'
          ? [...batch.merged, mergeReport(batch.model, edit)]
          : batch.merged,
      stored: storedBy(batch.stored, next, index),
    }),
  });
}

/** `after`, unless a placement `before` does not hold lies past the geometry limits. */
function withinLimits(
  before: Model,
  after: Model,
): Result.Result<Model, EditFailure> {
  const held = new Set(before.diagrams.flatMap(({ placements }) => placements));
  for (const diagram of after.diagrams) {
    if (before.diagrams.includes(diagram)) {
      continue;
    }
    const past = diagram.placements.find(
      (placement) => !held.has(placement) && !withinGeometryLimits(placement),
    );
    if (past !== undefined) {
      return Result.fail(
        EditFailure.PastLimits({ element: past.element, diagram: diagram.id }),
      );
    }
  }
  return Result.succeed(after);
}

type RunningBatch = Omit<AppliedBatch, 'newThreats'> & {
  readonly stored: ReadonlyMap<string, number>;
};

function storedBy(
  stored: ReadonlyMap<string, number>,
  model: Model,
  index: number,
): ReadonlyMap<string, number> {
  return new Map(
    unresolvedReferences(model).map((issue) => {
      const key = unresolvedKey(model, issue);
      return [key, stored.get(key) ?? index];
    }),
  );
}

function firstUnresolved(batch: RunningBatch): RefusedEdit | undefined {
  const first = unresolvedReferences(batch.model)
    .map((issue) => ({
      issue,
      index: batch.stored.get(unresolvedKey(batch.model, issue)) ?? 0,
    }))
    .reduce<{ issue: ParseIssue; index: number } | undefined>(
      (earliest, candidate) =>
        earliest === undefined || candidate.index < earliest.index
          ? candidate
          : earliest,
      undefined,
    );
  return first === undefined
    ? undefined
    : {
        index: first.index,
        failure: EditFailure.UnresolvedReference({
          holder: referenceHolder(batch.model, first.issue),
          issue: { ...first.issue, path: first.issue.path.slice(2) },
        }),
      };
}

function unresolvedKey(model: Model, issue: ParseIssue): string {
  const { kind, id } = referenceHolder(model, issue);
  const [, , field] = issue.path;
  return JSON.stringify([kind, id, field, issue.detail]);
}

function referenceHolder(model: Model, issue: ParseIssue): ReferenceHolder {
  const [register, at] = issue.path;
  const position = typeof at === 'number' ? at : -1;
  switch (register) {
    case 'threats':
      return { kind: 'threat', id: model.threats[position]?.id ?? '' };
    case 'mitigations':
      return { kind: 'mitigation', id: model.mitigations[position]?.id ?? '' };
    case 'assumptions':
      return { kind: 'assumption', id: model.assumptions[position]?.id ?? '' };
    default:
      return { kind: 'element', id: model.elements[position]?.id ?? '' };
  }
}

/** Which change was refused, with its op, and what was said of it, as lines for a result. */
export function renderRefusedEdit(
  refused: RefusedEdit,
  opAt: (index: number) => string,
): readonly string[] {
  return [
    `The change at index ${String(refused.index)} (${opAt(refused.index)}) was refused, so none of the batch was applied and the file is as it was.`,
    describeEditRefusal(refused.failure),
  ];
}

function applyEdit(
  model: Model,
  edit: ModelEdit,
): Result.Result<Model, OperationFailure | EditFailure> {
  return Result.flatMap(onDiagramNamed(model, edit), (named) =>
    edited(model, named),
  );
}

function edited(
  model: Model,
  edit: ModelEdit,
): Result.Result<Model, OperationFailure | EditFailure> {
  if (isRegisterEdit(edit)) {
    return applyRegisterEdit(model, edit);
  }
  switch (edit.op) {
    case 'add_element':
      return Result.flatMap(
        addedElement(edit.element, autoPlaceOn(model, edit.diagram)),
        (element): Result.Result<Model, OperationFailure> =>
          addElement(model, edit.diagram, element, undefined, 'later'),
      );
    case 'set_element_properties':
      return setElementProperties(
        model,
        edit.element,
        editedProperties(edit),
        'later',
      );
    case 'add_relationship':
      return addRelationship(
        model,
        edit.element,
        edit.list,
        edit.related,
        'later',
      );
    case 'remove_relationship':
      return removeRelationship(
        model,
        edit.element,
        edit.list,
        edit.related,
        'later',
      );
    case 'remove_element':
      return removeElement(model, edit.element);
    case 'place_element':
      return Result.flatMap(
        placementFor(
          edit,
          autoPlaceOn(model, edit.diagram),
          model.elements.some(
            ({ id, kind }) => id === edit.element && kind === 'trust-boundary',
          ),
          () => copiedPlacement(model, edit),
        ),
        (placement): Result.Result<Model, OperationFailure> =>
          placeElement(model, edit.diagram, placement),
      );
    case 'unplace_element':
      return unplaceElement(model, edit.diagram, edit.element);
    case 'merge_elements':
      return mergeElements(model, edit.element, edit.into);
    case 'move_element':
      return onItsDiagram(model, edit, (diagram) =>
        movedElement(model, diagram, edit),
      );
    case 'resize_element':
      return onItsDiagram(model, edit, (diagram) =>
        resizeElement(model, diagram, edit.element, edit.size),
      );
    case 'set_boundary_shape':
      return onItsDiagram(model, edit, (diagram) =>
        setBoundaryShape(model, diagram, edit.element, edit.shape),
      );
    case 'rename_element':
      return renameElement(model, edit.element, edit.name);
    case 'edit_note':
      return editNote(model, edit.element, edit.text);
    case 'set_element_details':
      return setElementDetails(model, edit.element, edit);
    case 'set_accent':
      return accented(model, edit);
    case 'set_flow_waypoints':
      return onItsDiagram(model, edit, (diagram) =>
        setFlowWaypoints(model, diagram, edit.element, edit.waypoints),
      );
    case 'set_flow_direction':
      return setFlowDirection(model, edit.element, edit.bidirectional);
    case 'reconnect_flow':
      return onItsDiagram(model, edit, (diagram) =>
        reconnectFlow(
          model,
          diagram,
          edit.element,
          edit.side,
          edit.endpoint,
          edit.anchor,
        ),
      );
    case 'set_flow_end_position':
      return onItsDiagram(model, edit, (diagram) =>
        setFlowEndPosition(
          model,
          diagram,
          edit.element,
          edit.side,
          edit.position,
        ),
      );
    case 'reverse_flow':
      return reverseFlow(model, edit.element);
    case 'route_flows':
      return routed(model, edit.diagram, edit);
    case 'lay_out_diagram':
      return laidOutDiagram(model, edit);
    case 'add_diagram':
      return addDiagram(model, { id: edit.diagram, title: edit.title });
    case 'rename_diagram':
      return renameDiagram(model, edit.diagram, edit.title);
    case 'remove_diagram':
      return removeDiagram(model, edit.diagram);
    case 'set_model_metadata':
      return setModelMetadata(model, edit);
    default:
      return unappliedEdit(edit);
  }
}

function onDiagramNamed<
  Edit extends {
    readonly op: string;
    readonly diagram?: DiagramId | undefined;
  },
>(model: Model, edit: Edit): Result.Result<Edit, EditFailure> {
  if (edit.op === 'add_diagram' || edit.diagram === undefined) {
    return Result.succeed(edit);
  }
  const named = diagramsNamed(model.diagrams, edit.diagram);
  const [first] = named;
  if (first === undefined) {
    return Result.succeed(edit);
  }
  return first.id === edit.diagram || named.length === 1
    ? Result.succeed({ ...edit, diagram: first.id })
    : Result.fail(
        EditFailure.AmbiguousDiagram({
          name: edit.diagram,
          diagramIds: named.map(({ id }) => id),
        }),
      );
}

function autoPlaceOn(model: Model, diagramId: string): AutoPlace {
  const diagram = model.diagrams.find(({ id }) => id === diagramId);
  return {
    index: diagram?.placements.length ?? 0,
    drawn: diagram === undefined ? [] : drawnElements(model, diagram),
    routes: () =>
      diagram === undefined
        ? []
        : layoutDiagram(diagram, model).edges.map(edgePoints),
  };
}

function onItsDiagram(
  model: Model,
  { element: elementId, diagram: named }: z.infer<typeof drawnEditSchema>,
  edit: (diagramId: DiagramId) => Result.Result<Model, OperationFailure>,
): Result.Result<Model, OperationFailure> {
  if (named !== undefined) {
    return edit(named);
  }
  const diagrams = diagramsOf(model, elementId);
  const [diagram] = diagrams;
  if (diagram === undefined) {
    return Result.fail(OperationFailure.UnknownElement({ elementId }));
  }
  return diagrams.length === 1
    ? edit(diagram.id)
    : Result.fail(
        OperationFailure.ElementOnSeveralDiagrams({
          elementId,
          diagramIds: diagrams.map(({ id }) => id),
        }),
      );
}

function copiedPlacement(
  model: Model,
  { diagram, element }: { diagram: DiagramId; element: ElementId },
): Result.Result<Placement, OperationFailure | EditFailure> {
  if (!model.elements.some(({ id }) => id === element)) {
    return Result.fail(OperationFailure.UnknownElement({ elementId: element }));
  }
  const drawn = model.diagrams
    .find(({ id }) => id === diagram)
    ?.placements.some((placement) => placement.element === element);
  if (drawn === true) {
    return Result.fail(
      OperationFailure.ElementAlreadyOnDiagram({
        elementId: element,
        diagramId: diagram,
      }),
    );
  }
  const placement = placementAsElsewhere(model, diagram, element);
  return placement === undefined
    ? Result.fail(
        EditFailure.RefusedChange({
          reason:
            'no other diagram draws the element, so there is no drawing to copy: give a `placement`',
        }),
      )
    : Result.succeed(placement);
}

function movedElement(
  model: Model,
  diagramId: DiagramId,
  {
    element,
    position,
    offset,
  }: Pick<
    Extract<ModelEdit, { op: 'move_element' }>,
    'element' | 'position' | 'offset'
  >,
): Result.Result<Model, OperationFailure> {
  if (position === undefined) {
    return moveElement(model, diagramId, element, offset ?? { x: 0, y: 0 });
  }
  const [box] = model.diagrams
    .filter(({ id }) => id === diagramId)
    .flatMap((diagram) => drawnElements(model, diagram))
    .filter(({ id }) => id === element)
    .flatMap(boxesOf);
  return box === undefined
    ? Result.flatMap(
        moveElement(model, diagramId, element, { x: 0, y: 0 }),
        (): Result.Result<Model, OperationFailure> =>
          Result.fail(
            OperationFailure.NotBoxElement({ elementId: element, diagramId }),
          ),
      )
    : moveElement(model, diagramId, element, {
        x: position.x - box.position.x,
        y: position.y - box.position.y,
      });
}

function routed(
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

function laidOutDiagram(
  model: Model,
  edit: Extract<ModelEdit, { op: 'lay_out_diagram' }>,
): Result.Result<Model, OperationFailure | EditFailure> {
  return Result.flatMap(
    elementsToPlace(model, edit.diagram, edit),
    ({
      elements,
      pinned,
      contain,
    }): Result.Result<Model, OperationFailure | EditFailure> => {
      const diagram = model.diagrams.find(({ id }) => id === edit.diagram);
      if (diagram === undefined) {
        return Result.succeed(model);
      }
      const boxes = placeElements(diagram, model, {
        elements,
        pinned,
        contain,
        direction: edit.direction,
      });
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
                placed.diagrams.find(({ id }) => id === diagram.id) ?? diagram,
                new Set([
                  ...elements,
                  ...[...contain.values()].flatMap((held) => [...held]),
                ]),
              ),
      );
    },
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

function accented(
  model: Model,
  edit: Extract<ModelEdit, { op: 'set_accent' }>,
): Result.Result<Model, OperationFailure> {
  const accent = edit.accent === noAccent ? undefined : edit.accent;
  return edit.elements.reduce<Result.Result<Model, OperationFailure>>(
    (outcome, element) =>
      Result.flatMap(outcome, (current) =>
        onItsDiagram(current, { element, diagram: edit.diagram }, (diagram) =>
          setAccent(current, diagram, [element], accent),
        ),
      ),
    Result.succeed(model),
  );
}

function mergeReport(
  model: Model,
  { element, into }: Extract<ModelEdit, { op: 'merge_elements' }>,
): MergeReport {
  const outcome = mergeOutcome(model, element, into);
  return {
    element,
    into,
    movedOn: outcome.moved.map(({ id }) => id),
    droppedOn: outcome.dropped.map(({ id }) => id),
    threats: [...outcome.threats],
    assumptions: [...outcome.assumptions],
    flows: [...outcome.flows],
  };
}

function isRecordRemoval(edit: ModelEdit): boolean {
  return edit.op === 'remove_mitigation' || edit.op === 'remove_assumption';
}

function recordKey(record: RecordReference): string {
  return `${record.kind} ${record.id}`;
}

function firstOfEach<Culled>(
  culled: readonly Culled[],
  key: (item: Culled) => string,
  held: ReadonlySet<string>,
): Culled[] {
  return [
    ...new Map(
      culled
        .filter((item) => held.has(key(item)))
        .map((item) => [key(item), item]),
    ).values(),
  ];
}
